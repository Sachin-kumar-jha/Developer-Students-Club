import { motion } from "framer-motion";
import { toast } from "react-toastify";
import { useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import {
  clearMessages,
  registerForEvent,
  createRazorpayOrder,
  verifyRazorpayPayment,
} from "../redux/slices/eventSlice.js";
import { fetchRegistrations } from "../redux/slices/registrationSlice.js";
import { setUser } from "../redux/slices/authSlice.js";
import axios from "axios";
import { useCallback, useEffect, useRef, useState } from "react";
import AuthModal from "../components/AuthModal.jsx";
import {
  MessageCircle,
  ExternalLink,
  Check,
  Copy,
  X,
  Laptop,
  Phone,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";

const PENDING_PAYMENTS_KEY = "dsc_pending_razorpay_payments";

const normalizeDigits = (val) => {
  let digits = String(val || "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return digits.slice(0, 10);
};

const readPendingPayments = () => {
  try {
    const parsed = JSON.parse(localStorage.getItem(PENDING_PAYMENTS_KEY) || "{}");
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
};

const savePendingPayment = (eventId, payload) => {
  try {
    const map = readPendingPayments();
    map[eventId] = payload;
    localStorage.setItem(PENDING_PAYMENTS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage error
  }
};

const clearPendingPayment = (eventId) => {
  try {
    const map = readPendingPayments();
    delete map[eventId];
    localStorage.setItem(PENDING_PAYMENTS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage error
  }
};

export default function EventCard({ event, index, isPast, isAdmin, onRefresh }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { loading } = useSelector((state) => state.events);
  const { user } = useSelector((state) => state.auth);
  const { registrations } = useSelector((state) => state.registrations);

  const isRegistered = registrations?.some(
    (r) => (r.eventId?._id || r.eventId) === event._id
  );
  const myRegistration = registrations?.find(
    (r) => (r.eventId?._id || r.eventId) === event._id
  );

  const effectiveWhatsappLink =
    event.whatsappLink || myRegistration?.eventId?.whatsappLink || "";

  const [isAuthModalOpen, setAuthModalOpen] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [paymentEvent, setPaymentEvent] = useState(null);
  const [freeEventModal, setFreeEventModal] = useState(null);
  const [referralCode, setReferralCode] = useState("");
  const [referralError, setReferralError] = useState("");
  const [hasLaptop, setHasLaptop] = useState(null); // null | true | false
  const [laptopError, setLaptopError] = useState("");
  const [phoneInput, setPhoneInput] = useState("");
  const [phoneError, setPhoneError] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [pendingProof, setPendingProof] = useState(null);
  const [registrationSuccessModal, setRegistrationSuccessModal] = useState(null);
  const [copied, setCopied] = useState(false);
  const checkingOrderRef = useRef(false);

  const checkOrderWithBackend = useCallback(
    async (entry, targetEvent) => {
      if (!entry?.razorpay_order_id || !user || checkingOrderRef.current) return false;
      checkingOrderRef.current = true;
      try {
        const res = await axios.post(
          `${import.meta.env.VITE_API_URL}/api/registration/check-order/${entry.razorpay_order_id}`,
          {},
          { withCredentials: true, timeout: 15000 }
        );

        if (res.data?.paid) {
          clearPendingPayment(entry.id || event._id);
          setPendingProof(null);
          setPaymentEvent(null);
          toast.success(res.data?.message || "Payment verified. Your registration is confirmed!");
          const savedPhone = res.data?.phone || entry.phone || "";
          if (savedPhone && !user.phone) {
            dispatch(setUser({ ...user, phone: savedPhone }));
          }
          dispatch(fetchRegistrations({ userId: user.id || user._id, role: user.role }));
          if (onRefresh) onRefresh();

          setRegistrationSuccessModal({
            title: res.data?.eventTitle || targetEvent?.title || event.title,
            whatsappLink: res.data?.whatsappLink || targetEvent?.whatsappLink || event.whatsappLink || "",
            referralCode: res.data?.registration?.referralCode || "",
            orderId: entry.razorpay_order_id,
            paymentId: res.data?.registration?.razorpayPaymentId || entry.razorpay_payment_id || "",
            hasLaptop: res.data?.registration?.hasLaptop ?? entry.hasLaptop,
            phone: savedPhone,
          });
          return true;
        }
        return false;
      } catch {
        return false;
      } finally {
        checkingOrderRef.current = false;
      }
    },
    [dispatch, event._id, event.title, event.whatsappLink, onRefresh, user]
  );

  // Restore pending payment proof / silently auto-check unpaid orderId after reload or UPI app switch
  useEffect(() => {
    if (!event?._id || isRegistered) {
      if (isRegistered && event?._id) clearPendingPayment(event._id);
      setPendingProof(null);
      return;
    }

    const stored = readPendingPayments()[event._id];
    if (!stored?.razorpay_order_id) return;

    // Expire orderId-only entries older than 2 hours
    const twoHoursMs = 2 * 60 * 60 * 1000;
    if (!stored.razorpay_payment_id && stored.createdAt && Date.now() - stored.createdAt > twoHoursMs) {
      clearPendingPayment(event._id);
      return;
    }

    if (stored.razorpay_payment_id) {
      setPendingProof(stored);
    }

    if (!user) return;

    // Immediately check on mount and whenever student returns from GPay/PhonePe/Paytm
    checkOrderWithBackend(stored, event);

    const handleReturn = () => {
      if (document.visibilityState === "visible") {
        const latest = readPendingPayments()[event._id];
        if (latest?.razorpay_order_id) {
          checkOrderWithBackend(latest, event);
        }
      }
    };

    document.addEventListener("visibilitychange", handleReturn);
    window.addEventListener("focus", handleReturn);
    return () => {
      document.removeEventListener("visibilitychange", handleReturn);
      window.removeEventListener("focus", handleReturn);
    };
  }, [event, isRegistered, user, checkOrderWithBackend]);

  const resetModalInputs = () => {
    setReferralCode("");
    setReferralError("");
    setHasLaptop(null);
    setLaptopError("");
    setPhoneInput(normalizeDigits(user?.phone || ""));
    setPhoneError("");
  };

  const validateCommonInputs = () => {
    let valid = true;

    if (hasLaptop === null) {
      setLaptopError("Please select Yes or No for the laptop poll.");
      valid = false;
    }

    const effectivePhone = normalizeDigits(user?.phone || phoneInput);
    if (!/^[6-9]\d{9}$/.test(effectivePhone)) {
      setPhoneError("Please enter a valid 10-digit Indian mobile number.");
      valid = false;
    }

    return { valid, effectivePhone };
  };

  const executePaymentVerification = async (proof, targetEvent) => {
    setIsVerifying(true);
    const verifyResult = await dispatch(
      verifyRazorpayPayment({
        id: proof.id,
        razorpay_order_id: proof.razorpay_order_id,
        razorpay_payment_id: proof.razorpay_payment_id,
        razorpay_signature: proof.razorpay_signature,
        referralCode: proof.referralCode || "",
        hasLaptop: proof.hasLaptop,
        phone: proof.phone || "",
      })
    );
    setIsVerifying(false);

    if (verifyRazorpayPayment.fulfilled.match(verifyResult)) {
      clearPendingPayment(proof.id);
      setPendingProof(null);
      toast.success(verifyResult.payload.message || "Payment verified successfully!");
      setPaymentEvent(null);
      resetModalInputs();

      const savedPhone = verifyResult.payload?.phone || proof.phone || "";
      if (user && savedPhone && !user.phone) {
        dispatch(setUser({ ...user, phone: savedPhone }));
      }
      if (user) {
        dispatch(fetchRegistrations({ userId: user.id || user._id, role: user.role }));
      }
      if (onRefresh) onRefresh();

      const groupLink =
        verifyResult.payload?.whatsappLink ||
        targetEvent?.whatsappLink ||
        event.whatsappLink ||
        "";
      const usedReferral = verifyResult.payload?.registration?.referralCode || "";
      setRegistrationSuccessModal({
        title: targetEvent?.title || event.title,
        whatsappLink: groupLink,
        referralCode: usedReferral,
        orderId: proof.razorpay_order_id,
        paymentId: proof.razorpay_payment_id,
        hasLaptop: proof.hasLaptop,
        phone: savedPhone,
      });
      return true;
    }

    const errMsg =
      verifyResult.payload ||
      "Payment received, but verification could not finish yet. Click Retry Verification below.";
    setPendingProof(proof);
    savePendingPayment(proof.id, proof);
    toast.error(errMsg);
    return false;
  };

  const submitFreeRegistration = async (targetEvent, code = "") => {
    const { valid, effectivePhone } = validateCommonInputs();
    if (!valid) return;

    dispatch(clearMessages());
    setReferralError("");
    const result = await dispatch(
      registerForEvent({
        id: targetEvent._id,
        referralCode: code,
        hasLaptop,
        phone: effectivePhone,
      })
    );

    if (registerForEvent.fulfilled.match(result)) {
      toast.success(result.payload.message);
      if (user && effectivePhone && !user.phone) {
        dispatch(setUser({ ...user, phone: effectivePhone }));
      }
      setFreeEventModal(null);
      resetModalInputs();
      if (user) {
        dispatch(fetchRegistrations({ userId: user.id || user._id, role: user.role }));
      }
      if (onRefresh) onRefresh();

      const groupLink = result.payload?.whatsappLink || event.whatsappLink || "";
      const usedReferral = result.payload?.registration?.referralCode || "";
      setRegistrationSuccessModal({
        title: event.title,
        whatsappLink: groupLink,
        referralCode: usedReferral,
        hasLaptop,
        phone: effectivePhone,
      });
    } else {
      const errMsg = result.payload || "Failed to register for event";
      if (String(errMsg).toLowerCase().includes("referral")) {
        setReferralError(errMsg);
      } else if (String(errMsg).toLowerCase().includes("laptop")) {
        setLaptopError(errMsg);
      } else if (String(errMsg).toLowerCase().includes("mobile") || String(errMsg).toLowerCase().includes("phone")) {
        setPhoneError(errMsg);
      }
      toast.error(errMsg);
    }
  };

  const handleRegister = () => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }

    resetModalInputs();

    if ((event.fee || 0) > 0) {
      setPaymentEvent(event);
      return;
    }

    // Always open modal for free events too so we capture the Laptop Poll (and phone if missing)
    setFreeEventModal(event);
  };

  const handlePaidRegister = async (e) => {
    e.preventDefault();
    const targetEvent = paymentEvent;
    if (!targetEvent) return;

    const { valid, effectivePhone } = validateCommonInputs();
    if (!valid) return;

    if (!window.Razorpay) {
      toast.error(
        "Razorpay checkout could not load. Please disable ad-blockers or refresh the page."
      );
      return;
    }

    dispatch(clearMessages());
    setReferralError("");
    const trimmedReferral = targetEvent.referralEnabled
      ? referralCode.trim().toUpperCase()
      : "";
    const chosenLaptop = hasLaptop;

    // 1. Validate inputs & create Razorpay order persisted on backend
    const orderResult = await dispatch(
      createRazorpayOrder({
        id: targetEvent._id,
        referralCode: trimmedReferral,
        hasLaptop: chosenLaptop,
        phone: effectivePhone,
      })
    );

    if (!createRazorpayOrder.fulfilled.match(orderResult)) {
      const errMsg = orderResult.payload || "Failed to initiate payment";
      if (String(errMsg).toLowerCase().includes("referral")) {
        setReferralError(errMsg);
      } else if (String(errMsg).toLowerCase().includes("laptop")) {
        setLaptopError(errMsg);
      } else if (String(errMsg).toLowerCase().includes("mobile") || String(errMsg).toLowerCase().includes("phone")) {
        setPhoneError(errMsg);
      }
      toast.error(errMsg);
      return;
    }

    if (user && effectivePhone && !user.phone) {
      dispatch(setUser({ ...user, phone: effectivePhone }));
    }

    const { order, razorpayKeyId, referralCode: verifiedCode } = orderResult.payload;

    // Save pending orderId BEFORE opening Razorpay so UPI app-switch / tab-kill still auto-recovers
    const orderEntry = {
      id: targetEvent._id,
      eventTitle: targetEvent.title,
      razorpay_order_id: order.id,
      referralCode: verifiedCode || trimmedReferral,
      hasLaptop: chosenLaptop,
      phone: effectivePhone,
      createdAt: Date.now(),
    };
    savePendingPayment(targetEvent._id, orderEntry);

    // 2. Configure Razorpay checkout (mobile UPI & desktop friendly)
    const options = {
      key: razorpayKeyId,
      amount: order.amount,
      currency: order.currency,
      name: "Developer Students Club",
      description: `Registration fee for ${targetEvent.title}`,
      image: "/image.png",
      order_id: order.id,
      handler: async function (response) {
        const proof = {
          ...orderEntry,
          razorpay_order_id: response.razorpay_order_id,
          razorpay_payment_id: response.razorpay_payment_id,
          razorpay_signature: response.razorpay_signature,
        };
        // Persist immediately before network request so proof is never lost
        savePendingPayment(targetEvent._id, proof);
        setPendingProof(proof);
        await executePaymentVerification(proof, targetEvent);
      },
      prefill: {
        name: user?.name || "",
        email: user?.email || "",
        contact: effectivePhone,
      },
      notes: {
        eventId: String(targetEvent._id),
        userId: String(user?.id || user?._id || ""),
        hasLaptop: chosenLaptop ? "yes" : "no",
      },
      theme: {
        color: "#14b8a6",
      },
      modal: {
        ondismiss: async function () {
          // Student may have paid via UPI/QR and closed modal before handler fired — check server directly
          const recovered = await checkOrderWithBackend(orderEntry, targetEvent);
          if (!recovered) {
            setTimeout(() => {
              const latest = readPendingPayments()[targetEvent._id];
              if (latest?.razorpay_order_id) {
                checkOrderWithBackend(latest, targetEvent);
              }
            }, 3500);
            toast.info("Payment window closed");
          }
        },
      },
    };

    // 3. Open Razorpay checkout modal with failure handler
    const rzp = new window.Razorpay(options);
    rzp.on("payment.failed", async function (failureResp) {
      const reason =
        failureResp?.error?.description ||
        failureResp?.error?.reason ||
        "Payment failed. No amount was captured.";
      toast.error(reason);
      try {
        await axios.post(
          `${import.meta.env.VITE_API_URL}/api/registration/order-failed/${order.id}`,
          {
            reason,
            paymentId: failureResp?.error?.metadata?.payment_id || "",
          },
          { withCredentials: true }
        );
      } catch {
        // Non-blocking audit log
      }
    });
    rzp.open();
  };

  const handleResources = (eventId) => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    navigate(`/gallery/highlights/${eventId}`);
  };

  const handleEdit = (id) => {
    if (!isAdmin) return;
    navigate(`/events/edit/${id}`);
  };

  const handleMediaUpload = (eventId) => {
    if (!isAdmin) return;
    navigate(`/events/media-upload/${eventId}`);
  };

  const handleDelete = async (id) => {
    if (!isAdmin) return;
    setDeletingId(id);
    try {
      const res = await axios.delete(`${import.meta.env.VITE_API_URL}/api/events/${id}`, {
        withCredentials: true,
      });
      toast.success(res.data.message);
      if (onRefresh) onRefresh();
    } catch {
      toast.error("Failed to delete event.");
    } finally {
      setDeletingId(null);
    }
  };

  const renderLaptopAndPhoneFields = () => (
    <div className="space-y-4 mb-5">
      {/* Mobile Number Field (shown when user has no saved phone) */}
      {!user?.phone && (
        <div>
          <label className="text-gray-300 text-xs font-mono mb-1.5 flex items-center gap-1.5">
            <Phone className="w-3.5 h-3.5 text-teal-400" />
            Mobile Number <span className="text-red-400">*</span>
          </label>
          <div className="flex items-center rounded-xl bg-[#0F1A24]/90 border border-gray-700 focus-within:border-teal-400 transition overflow-hidden">
            <span className="px-3 py-2.5 text-xs font-mono text-teal-400 bg-teal-500/10 border-r border-gray-700 select-none">
              +91
            </span>
            <input
              type="tel"
              inputMode="numeric"
              maxLength={10}
              value={phoneInput}
              onChange={(e) => {
                setPhoneInput(normalizeDigits(e.target.value));
                if (phoneError) setPhoneError("");
              }}
              placeholder="9876543210"
              className="w-full px-3.5 py-2.5 bg-transparent text-white font-mono text-sm tracking-wider focus:outline-none"
            />
          </div>
          {phoneError && (
            <p className="text-red-400 text-xs font-mono mt-1.5">{phoneError}</p>
          )}
        </div>
      )}

      {/* Laptop Poll */}
      <div>
        <label className="text-gray-300 text-xs font-mono mb-2 flex items-center gap-1.5">
          <Laptop className="w-3.5 h-3.5 text-teal-400" />
          Do you have a laptop? <span className="text-red-400">*</span>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => {
              setHasLaptop(true);
              if (laptopError) setLaptopError("");
            }}
            className={`py-2.5 px-4 rounded-xl border font-mono text-sm font-bold transition cursor-pointer flex items-center justify-center gap-2 ${
              hasLaptop === true
                ? "bg-emerald-500/20 border-emerald-400 text-emerald-300 shadow-[0_0_15px_rgba(16,185,129,0.25)]"
                : "bg-[#0F1A24]/80 border-gray-700 text-gray-400 hover:border-teal-500/40 hover:text-white"
            }`}
          >
            <Check className={`w-4 h-4 ${hasLaptop === true ? "opacity-100" : "opacity-30"}`} />
            Yes
          </button>
          <button
            type="button"
            onClick={() => {
              setHasLaptop(false);
              if (laptopError) setLaptopError("");
            }}
            className={`py-2.5 px-4 rounded-xl border font-mono text-sm font-bold transition cursor-pointer flex items-center justify-center gap-2 ${
              hasLaptop === false
                ? "bg-amber-500/20 border-amber-400 text-amber-300 shadow-[0_0_15px_rgba(245,158,11,0.2)]"
                : "bg-[#0F1A24]/80 border-gray-700 text-gray-400 hover:border-teal-500/40 hover:text-white"
            }`}
          >
            <X className={`w-4 h-4 ${hasLaptop === false ? "opacity-100" : "opacity-30"}`} />
            No
          </button>
        </div>
        {laptopError && (
          <p className="text-red-400 text-xs font-mono mt-1.5">{laptopError}</p>
        )}
      </div>
    </div>
  );

  return (
    <>
      {isAuthModalOpen && <AuthModal onClose={() => setAuthModalOpen(false)} />}

      <motion.div
        key={event._id || event.id || index}
        className="bg-[#0A121A]/60 backdrop-blur-lg border border-teal-500/20 rounded-3xl p-5 sm:p-6 md:p-8 card-3d-hover shadow-2xl group mb-10"
        initial={{ opacity: 0, y: 30 }}
        whileInView={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: index * 0.15 }}
        viewport={{ once: true }}
      >
        {/* Pending Verification Recovery Banner */}
        {!isAdmin && !isRegistered && pendingProof?.razorpay_payment_id && (
          <div className="mb-6 p-4 rounded-2xl bg-amber-500/10 border border-amber-400/40 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
              <div className="text-xs font-mono">
                <p className="text-amber-300 font-bold">
                  Payment pending verification
                </p>
                <p className="text-gray-300 mt-0.5 break-all">
                  Pay ID: {pendingProof.razorpay_payment_id}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={isVerifying || loading}
              onClick={() => executePaymentVerification(pendingProof, event)}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-mono text-xs font-bold transition cursor-pointer disabled:opacity-60 flex-shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isVerifying ? "animate-spin" : ""}`} />
              {isVerifying ? "Verifying..." : "Retry Verification"}
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 md:gap-8 items-center">
          {/* Details Section */}
          <div className="md:col-span-7 text-left order-2 md:order-1">
            {/* Badges */}
            <div className="flex flex-wrap gap-2 mb-4">
              <span
                className={`text-[10px] font-semibold px-2.5 py-1 rounded-full uppercase tracking-wider ${
                  isPast
                    ? "bg-gray-800 text-gray-400 border border-gray-700/60"
                    : "bg-teal-500/10 text-teal-400 border border-teal-500/20"
                }`}
              >
                {isPast ? "Past Event" : "Upcoming"}
              </span>
              <span className="text-[10px] font-semibold bg-white/5 text-teal-300 border border-white/5 px-2.5 py-1 rounded-full uppercase tracking-wider">
                {(event.fee || 0) > 0 ? `Rs. ${event.fee}` : "Free"}
              </span>
            </div>

            <h3 className="text-xl sm:text-2xl font-bold text-white mb-3 group-hover:text-teal-300 transition-colors duration-300">
              {event.title}
            </h3>

            <p className="text-sm text-gray-400 font-light leading-relaxed mb-6">
              {event.description}
            </p>

            {/* Date Details */}
            <div className="flex flex-col gap-2 mb-6 font-mono text-xs text-gray-400">
              <div className="flex items-center gap-2">
                <span className="text-teal-400">▸ Start:</span>
                <span>
                  {new Date(event.startDate).toLocaleDateString("en-GB", {
                    day: "2-digit",
                    month: "long",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-teal-400">▸ End: &nbsp;</span>
                <span>
                  {new Date(event.endDate).toLocaleDateString("en-GB", {
                    day: "2-digit",
                    month: "long",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
            </div>

            {/* Action buttons */}
            <div className="flex flex-wrap gap-3">
              {!isAdmin && !isPast && (
                <motion.button
                  whileHover={isRegistered ? {} : { scale: 1.02 }}
                  whileTap={isRegistered ? {} : { scale: 0.98 }}
                  className={`w-full sm:w-auto px-6 py-3 font-bold font-mono uppercase tracking-wider rounded-xl transition-all duration-300 ${
                    isRegistered
                      ? "bg-gray-800 text-gray-500 border border-gray-700/60 cursor-not-allowed"
                      : "bg-gradient-to-r from-teal-500 to-cyan-500 text-black hover:shadow-[0_0_20px_rgba(20,184,166,0.4)] cursor-pointer"
                  }`}
                  disabled={loading || isVerifying || isRegistered}
                  onClick={handleRegister}
                >
                  {isVerifying
                    ? "Verifying Payment..."
                    : loading
                      ? "Processing..."
                      : isRegistered
                        ? myRegistration?.paymentStatus === "pending"
                          ? "Pending Approval"
                          : "Registered"
                        : (event.fee || 0) > 0
                          ? "Pay & Register"
                          : "Register Now ➔"}
                </motion.button>
              )}

              {!isAdmin && !isPast && isRegistered && effectiveWhatsappLink && (
                <motion.a
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  href={effectiveWhatsappLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:w-auto px-6 py-3 font-bold font-mono uppercase tracking-wider rounded-xl transition-all duration-300 bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-400 hover:to-green-500 text-black shadow-[0_0_20px_rgba(16,185,129,0.35)] flex items-center justify-center gap-2 cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4 fill-black text-black" />
                  <span>Join WhatsApp Group</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </motion.a>
              )}

              {!isAdmin && isPast && (
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className="px-6 py-3 bg-[#0F1A24] border border-gray-800 hover:border-teal-500/30 hover:bg-teal-500/10 text-teal-400 font-semibold font-mono uppercase tracking-wider rounded-xl cursor-pointer transition-all duration-300"
                  onClick={() => handleResources(event._id)}
                >
                  View Resources
                </motion.button>
              )}

              {isAdmin && (
                <div className="flex flex-wrap gap-2.5 mt-2">
                  <button
                    onClick={() => handleEdit(event._id)}
                    className="px-4 py-2 bg-[#0F1A24] border border-teal-500/40 text-teal-400 hover:bg-teal-500/10 font-mono text-xs font-semibold rounded-lg transition duration-300 cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => handleDelete(event._id)}
                    className="px-4 py-2 bg-red-950/20 border border-red-500/40 text-red-400 hover:bg-red-500/10 font-mono text-xs font-semibold rounded-lg transition duration-300 cursor-pointer"
                  >
                    {deletingId === event._id ? "Deleting..." : "Delete"}
                  </button>
                  <button
                    onClick={() => handleMediaUpload(event._id)}
                    className="px-4 py-2 bg-gradient-to-r from-teal-500 to-cyan-500 text-black font-mono text-xs font-bold rounded-lg hover:shadow-[0_0_15px_rgba(20,184,166,0.3)] transition duration-300 cursor-pointer"
                  >
                    Upload Media
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Image Section */}
          <div className="md:col-span-5 order-1 md:order-2">
            <div className="w-full h-52 sm:h-56 md:h-64 rounded-2xl overflow-hidden border border-gray-800/80 shadow-lg relative bg-gray-900/60">
              <img
                src={
                  event.image ||
                  "https://t3.ftcdn.net/jpg/14/13/82/90/240_F_1413829003_bQFOIiMsXDLCJYp8KbVTTabm7RUv8GS7.jpg"
                }
                alt={event.title}
                loading="lazy"
                className="w-full h-full object-cover group-hover:scale-105 transition-all duration-500"
              />
            </div>
          </div>
        </div>
      </motion.div>

      {/* Paid Registration Modal (Mobile & Laptop Responsive) */}
      {paymentEvent && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-md max-h-[92vh] overflow-y-auto bg-[#162330]/95 border border-teal-500/30 rounded-3xl p-6 sm:p-8 shadow-2xl relative backdrop-blur-xl my-auto">
            <h3 className="text-2xl font-bold mb-1 text-white">Event Registration</h3>
            <p className="text-teal-400 font-mono text-xs uppercase tracking-wider mb-5">
              &gt; Secure Payment Gateway
            </p>

            <div className="bg-[#0F1A24]/70 border border-gray-800 rounded-2xl p-4 mb-5 text-sm text-gray-300 text-left">
              <div className="mb-3">
                <span className="text-gray-500 block text-xs font-mono mb-0.5">Event Name</span>
                <span className="text-white font-semibold text-base sm:text-lg">{paymentEvent.title}</span>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <span className="text-gray-500 block text-xs font-mono mb-0.5">Registration Fee</span>
                  <span className="text-teal-300 font-extrabold text-xl">Rs. {paymentEvent.fee}</span>
                </div>
                <div>
                  <span className="text-gray-500 block text-xs font-mono mb-0.5">Currency</span>
                  <span className="text-white font-semibold text-base">INR</span>
                </div>
              </div>
            </div>

            {renderLaptopAndPhoneFields()}

            {paymentEvent.referralEnabled && (
              <div className="mb-5 text-left">
                <label className="text-gray-400 block text-xs font-mono mb-1.5">
                  Volunteer Referral Code <span className="text-gray-500">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={referralCode}
                  onChange={(e) => {
                    setReferralCode(e.target.value.toUpperCase());
                    if (referralError) setReferralError("");
                  }}
                  placeholder="Enter referral code (e.g. RS42)"
                  className="w-full px-4 py-2.5 rounded-xl bg-[#0F1A24]/80 border border-gray-700 focus:border-teal-400 focus:outline-none text-white font-mono text-sm uppercase tracking-wider"
                />
                {referralError && (
                  <p className="text-red-400 text-xs font-mono mt-1.5">{referralError}</p>
                )}
              </div>
            )}

            <div className="flex flex-col gap-3">
              <button
                type="button"
                disabled={loading || isVerifying}
                onClick={handlePaidRegister}
                className="w-full py-3.5 bg-gradient-to-r from-teal-500 to-cyan-500 text-black font-extrabold font-mono uppercase tracking-wider rounded-xl hover:shadow-[0_0_20px_rgba(20,184,166,0.4)] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer transition-all duration-300 text-center"
              >
                {isVerifying
                  ? "Verifying Payment..."
                  : loading
                    ? "Processing..."
                    : "Proceed to Pay"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPaymentEvent(null);
                  resetModalInputs();
                }}
                className="w-full py-3 rounded-xl bg-gray-800/80 hover:bg-gray-700 text-gray-300 font-bold hover:text-white transition duration-300 cursor-pointer text-center text-sm font-mono"
              >
                Cancel
              </button>
            </div>

            <div className="mt-5 flex items-center justify-center gap-2 text-gray-500 text-[10px] font-mono">
              <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span>
              <span>Secured by Razorpay · Auto-verified</span>
            </div>
          </div>
        </div>
      )}

      {/* Free Event Registration Modal (Laptop Poll + Phone + Optional Referral) */}
      {freeEventModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-md max-h-[92vh] overflow-y-auto bg-[#162330]/95 border border-teal-500/30 rounded-3xl p-6 sm:p-8 shadow-2xl relative backdrop-blur-xl my-auto">
            <h3 className="text-2xl font-bold mb-1 text-white">Event Registration</h3>
            <p className="text-teal-400 font-mono text-xs uppercase tracking-wider mb-5">
              &gt; Free Event Confirmation
            </p>

            <div className="bg-[#0F1A24]/70 border border-gray-800 rounded-2xl p-4 mb-5 text-sm text-gray-300 text-left">
              <span className="text-gray-500 block text-xs font-mono mb-0.5">Event Name</span>
              <span className="text-white font-semibold text-base sm:text-lg">{freeEventModal.title}</span>
            </div>

            {renderLaptopAndPhoneFields()}

            {freeEventModal.referralEnabled && (
              <div className="mb-5 text-left">
                <label className="text-gray-400 block text-xs font-mono mb-1.5">
                  Volunteer Referral Code <span className="text-gray-500">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={referralCode}
                  onChange={(e) => {
                    setReferralCode(e.target.value.toUpperCase());
                    if (referralError) setReferralError("");
                  }}
                  placeholder="Enter referral code (e.g. RS42)"
                  className="w-full px-4 py-2.5 rounded-xl bg-[#0F1A24]/80 border border-gray-700 focus:border-teal-400 focus:outline-none text-white font-mono text-sm uppercase tracking-wider"
                />
                {referralError && (
                  <p className="text-red-400 text-xs font-mono mt-1.5">{referralError}</p>
                )}
              </div>
            )}

            <div className="flex flex-col gap-3">
              <button
                type="button"
                disabled={loading}
                onClick={() =>
                  submitFreeRegistration(freeEventModal, referralCode.trim().toUpperCase())
                }
                className="w-full py-3.5 bg-gradient-to-r from-teal-500 to-cyan-500 text-black font-extrabold font-mono uppercase tracking-wider rounded-xl hover:shadow-[0_0_20px_rgba(20,184,166,0.4)] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer transition-all duration-300 text-center"
              >
                {loading ? "Registering..." : "Confirm Registration"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setFreeEventModal(null);
                  resetModalInputs();
                }}
                className="w-full py-3 rounded-xl bg-gray-800/80 hover:bg-gray-700 text-gray-300 font-bold hover:text-white transition duration-300 cursor-pointer text-center text-sm font-mono"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Registration Success Modal (Receipt + Laptop Poll + WhatsApp Group Link) */}
      {registrationSuccessModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="w-full max-w-lg max-h-[92vh] overflow-y-auto bg-[#0F1A24] border border-emerald-500/40 rounded-3xl p-6 sm:p-8 shadow-[0_0_50px_rgba(16,185,129,0.25)] relative text-center space-y-5 my-auto"
          >
            <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-emerald-500 via-teal-400 to-cyan-400"></div>

            <button
              onClick={() => setRegistrationSuccessModal(null)}
              className="absolute top-4 right-4 p-2 rounded-xl bg-gray-800/60 hover:bg-gray-700 text-gray-400 hover:text-white transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-emerald-500/20 border-2 border-emerald-400 flex items-center justify-center mx-auto shadow-[0_0_30px_rgba(16,185,129,0.3)]">
              <Check className="w-8 h-8 sm:w-10 sm:h-10 text-emerald-400" />
            </div>

            <div className="space-y-2">
              <span className="text-[11px] font-mono font-bold uppercase tracking-widest text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/20 inline-block">
                Registration Confirmed
              </span>
              <h3 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                You&apos;re In!
              </h3>
              <p className="text-gray-300 text-sm max-w-md mx-auto leading-relaxed">
                You have successfully registered for{" "}
                <strong className="text-teal-300">{registrationSuccessModal.title}</strong>.
              </p>

              {(registrationSuccessModal.paymentId ||
                typeof registrationSuccessModal.hasLaptop === "boolean" ||
                registrationSuccessModal.phone) && (
                <div className="text-left text-[11px] font-mono text-gray-300 bg-black/40 border border-gray-800 rounded-xl p-3.5 space-y-1 max-w-md mx-auto mt-3">
                  {registrationSuccessModal.orderId && (
                    <div>
                      <span className="text-gray-500">Order ID:</span>{" "}
                      <span className="break-all">{registrationSuccessModal.orderId}</span>
                    </div>
                  )}
                  {registrationSuccessModal.paymentId && (
                    <div>
                      <span className="text-gray-500">Payment ID:</span>{" "}
                      <span className="text-emerald-300 break-all">{registrationSuccessModal.paymentId}</span>
                    </div>
                  )}
                  {registrationSuccessModal.phone && (
                    <div>
                      <span className="text-gray-500">Mobile:</span> +91 {registrationSuccessModal.phone}
                    </div>
                  )}
                  {typeof registrationSuccessModal.hasLaptop === "boolean" && (
                    <div>
                      <span className="text-gray-500">Bringing Laptop:</span>{" "}
                      <span className={registrationSuccessModal.hasLaptop ? "text-emerald-400" : "text-amber-300"}>
                        {registrationSuccessModal.hasLaptop ? "Yes" : "No"}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {registrationSuccessModal.referralCode && (
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-teal-500/10 border border-teal-500/30 text-xs font-mono text-teal-300">
                  <span className="text-gray-400">Volunteer Referral Code:</span>
                  <span className="font-bold tracking-wider text-teal-300">
                    {registrationSuccessModal.referralCode}
                  </span>
                </div>
              )}
            </div>

            {registrationSuccessModal.whatsappLink && (
              <div className="p-5 rounded-2xl bg-gradient-to-br from-emerald-950/40 via-black/60 to-[#0F1A24] border-2 border-emerald-500/40 shadow-[0_0_40px_rgba(16,185,129,0.2)] text-left space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center flex-shrink-0">
                    <MessageCircle className="w-5 h-5 text-emerald-400 fill-emerald-400/20" />
                  </div>
                  <div>
                    <h4 className="text-sm sm:text-base font-bold text-white">Join the Official WhatsApp Group</h4>
                    <p className="text-xs text-gray-400 font-mono">
                      Workshop links, room venues &amp; announcements
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 p-2.5 rounded-xl bg-black/60 border border-gray-800 text-xs font-mono text-gray-400 break-all">
                  <span className="truncate flex-1 text-teal-300 select-all">
                    {registrationSuccessModal.whatsappLink}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(registrationSuccessModal.whatsappLink);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                      toast.info("WhatsApp link copied to clipboard!");
                    }}
                    className="px-3 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 text-xs flex items-center gap-1.5 transition flex-shrink-0 cursor-pointer font-sans font-medium"
                  >
                    {copied ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copied ? "Copied" : "Copy"}</span>
                  </button>
                </div>

                <a
                  href={registrationSuccessModal.whatsappLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2.5 w-full py-3.5 bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-400 hover:to-green-500 text-black font-extrabold font-mono uppercase tracking-wider rounded-xl transition shadow-[0_0_25px_rgba(16,185,129,0.4)] text-sm cursor-pointer"
                >
                  <MessageCircle className="w-5 h-5 fill-black" />
                  Join WhatsApp Group Now
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>
            )}

            <button
              type="button"
              onClick={() => setRegistrationSuccessModal(null)}
              className="w-full py-3 rounded-xl bg-gray-800/80 hover:bg-gray-700 text-gray-300 font-bold hover:text-white transition duration-300 cursor-pointer text-center text-sm font-mono"
            >
              Done / Close
            </button>
          </motion.div>
        </div>
      )}
    </>
  );
}
