import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axios from "axios";

const normalizeEvents = (payload) => {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.events)) return payload.events;
  if (Array.isArray(payload?.data)) return payload.data;
  return [];
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Fetch all events
export const fetchEvents = createAsyncThunk("events/fetchEvents", async (_, { rejectWithValue }) => {
  try {
    const res = await axios.get(`${import.meta.env.VITE_API_URL}/api/events`);
    return normalizeEvents(res.data);
  } catch (err) {
    return rejectWithValue(err.response?.data || { message: "Failed to fetch events" });
  }
});

export const registerForEvent = createAsyncThunk(
  "events/registerForEvent",
  async (arg, { rejectWithValue }) => {
    try {
      const id = typeof arg === "string" ? arg : arg?.id;
      const referralCode = typeof arg === "object" ? arg?.referralCode || "" : "";
      const hasLaptop = typeof arg === "object" ? arg?.hasLaptop : undefined;
      const phone = typeof arg === "object" ? arg?.phone || "" : "";

      const response = await axios.post(
        `${import.meta.env.VITE_API_URL}/api/registration/register/${id}`,
        { referralCode, hasLaptop, phone },
        { withCredentials: true }
      );
      return response.data;
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to register for event"
      );
    }
  }
);

export const registerForPaidEvent = createAsyncThunk(
  "events/registerForPaidEvent",
  async ({ id, paymentScreenshot, hasLaptop, phone }, { rejectWithValue }) => {
    try {
      const formData = new FormData();
      formData.append("paymentScreenshot", paymentScreenshot);
      if (typeof hasLaptop === "boolean") formData.append("hasLaptop", String(hasLaptop));
      if (phone) formData.append("phone", phone);

      const response = await axios.post(
        `${import.meta.env.VITE_API_URL}/api/registration/register-paid/${id}`,
        formData,
        { withCredentials: true }
      );

      return response.data;
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to submit paid registration"
      );
    }
  }
);

export const createRazorpayOrder = createAsyncThunk(
  "events/createRazorpayOrder",
  async (arg, { rejectWithValue }) => {
    try {
      const id = typeof arg === "string" ? arg : arg?.id;
      const referralCode = typeof arg === "object" ? arg?.referralCode || "" : "";
      const hasLaptop = typeof arg === "object" ? arg?.hasLaptop : undefined;
      const phone = typeof arg === "object" ? arg?.phone || "" : "";

      const response = await axios.post(
        `${import.meta.env.VITE_API_URL}/api/registration/create-order/${id}`,
        { referralCode, hasLaptop, phone },
        { withCredentials: true }
      );
      return response.data;
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.error ||
          error.response?.data?.message ||
          "Failed to initiate payment order"
      );
    }
  }
);

/**
 * Verifies a Razorpay payment with automatic retries on transient network/5xx errors
 * (prevents dropped registrations during Render cold-starts or mobile signal switches).
 */
export const verifyRazorpayPayment = createAsyncThunk(
  "events/verifyRazorpayPayment",
  async (
    {
      id,
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      referralCode,
      hasLaptop,
      phone,
    },
    { rejectWithValue }
  ) => {
    const maxAttempts = 3;
    let lastError = null;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const response = await axios.post(
          `${import.meta.env.VITE_API_URL}/api/registration/verify-payment/${id}`,
          {
            razorpay_order_id,
            razorpay_payment_id,
            razorpay_signature,
            referralCode: referralCode || "",
            hasLaptop,
            phone: phone || "",
          },
          { withCredentials: true, timeout: 25000 }
        );
        return response.data;
      } catch (error) {
        lastError = error;
        const status = error.response?.status;
        const isTransient = !status || status >= 500 || status === 429;
        if (isTransient && attempt < maxAttempts) {
          await sleep(1200 * attempt);
          continue;
        }
        break;
      }
    }

    return rejectWithValue(
      lastError?.response?.data?.message ||
        lastError?.response?.data?.error ||
        lastError?.message ||
        "Payment verification failed"
    );
  }
);

const eventSlice = createSlice({
  name: "events",
  initialState: {
    events: [],
    successMessage: null,
    loading: false,
    error: null,
  },
  reducers: {
    clearMessages: (state) => {
      state.error = null;
      state.successMessage = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchEvents.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchEvents.fulfilled, (state, action) => {
        state.loading = false;
        state.events = action.payload;
        state.error = null;
      })
      .addCase(fetchEvents.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload?.message || "Failed to fetch events";
      })
      .addCase(registerForEvent.pending, (state) => {
        state.loading = true;
        state.error = null;
        state.successMessage = null;
      })
      .addCase(registerForEvent.fulfilled, (state, action) => {
        state.loading = false;
        state.successMessage = action.payload.message;
        state.error = null;
      })
      .addCase(registerForEvent.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(registerForPaidEvent.pending, (state) => {
        state.loading = true;
        state.error = null;
        state.successMessage = null;
      })
      .addCase(registerForPaidEvent.fulfilled, (state, action) => {
        state.loading = false;
        state.successMessage = action.payload.message;
      })
      .addCase(registerForPaidEvent.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(createRazorpayOrder.pending, (state) => {
        state.loading = true;
        state.error = null;
        state.successMessage = null;
      })
      .addCase(createRazorpayOrder.fulfilled, (state) => {
        state.loading = false;
      })
      .addCase(createRazorpayOrder.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(verifyRazorpayPayment.pending, (state) => {
        state.loading = true;
        state.error = null;
        state.successMessage = null;
      })
      .addCase(verifyRazorpayPayment.fulfilled, (state, action) => {
        state.loading = false;
        state.successMessage = action.payload.message;
      })
      .addCase(verifyRazorpayPayment.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      });
  },
});

export const { clearMessages } = eventSlice.actions;
export default eventSlice.reducer;
