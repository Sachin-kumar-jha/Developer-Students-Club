import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useDispatch, useSelector } from "react-redux";
import { Phone, ShieldCheck, X } from "lucide-react";
import axios from "axios";
import { toast } from "react-toastify";
import { setUser } from "../redux/slices/authSlice";

const SESSION_DISMISS_KEY = "dsc_phone_prompt_dismissed";

const normalizeDigits = (val) => {
  let digits = String(val || "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return digits.slice(0, 10);
};

export default function PhoneCaptureModal({ isPreloading }) {
  const dispatch = useDispatch();
  const { user } = useSelector((state) => state.auth);
  const [phone, setPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (isPreloading || !user || user.phone) {
      setIsOpen(false);
      return;
    }

    let dismissed = false;
    try {
      dismissed = sessionStorage.getItem(SESSION_DISMISS_KEY) === "1";
    } catch {
      dismissed = false;
    }
    if (dismissed) {
      setIsOpen(false);
      return;
    }

    let cancelled = false;
    // Double-check live profile first so users who already saved a phone elsewhere aren't prompted
    (async () => {
      try {
        const res = await axios.get(`${import.meta.env.VITE_API_URL}/api/users/profile`, {
          withCredentials: true,
        });
        const livePhone = res.data?.user?.phone || "";
        if (cancelled) return;
        if (livePhone) {
          dispatch(setUser({ ...user, phone: livePhone }));
          setIsOpen(false);
        } else {
          setIsOpen(true);
        }
      } catch {
        if (!cancelled) setIsOpen(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isPreloading, user?.id, user?._id, user?.phone, dispatch]);

  const handleDismiss = () => {
    try {
      sessionStorage.setItem(SESSION_DISMISS_KEY, "1");
    } catch {
      // Ignore storage error
    }
    setIsOpen(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanPhone = normalizeDigits(phone);
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      setError("Please enter a valid 10-digit Indian mobile number.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const res = await axios.put(
        `${import.meta.env.VITE_API_URL}/api/users/phone`,
        { phone: cleanPhone },
        { withCredentials: true }
      );
      dispatch(setUser({ ...user, phone: res.data?.phone || cleanPhone }));
      toast.success("Mobile number saved successfully!");
      setIsOpen(false);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to save mobile number.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 20 }}
            transition={{ duration: 0.25 }}
            className="w-full max-w-md bg-[#0F1A24] border border-teal-500/40 rounded-3xl p-6 sm:p-7 shadow-[0_0_50px_rgba(20,184,166,0.2)] relative overflow-hidden text-white"
          >
            <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-teal-500 via-cyan-400 to-emerald-400" />

            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Close mobile prompt"
              className="absolute top-4 right-4 p-1.5 rounded-lg bg-gray-800/70 hover:bg-gray-700 text-gray-400 hover:text-white transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3 mb-4 pt-1">
              <div className="w-11 h-11 rounded-2xl bg-teal-500/15 border border-teal-400/35 flex items-center justify-center flex-shrink-0">
                <Phone className="w-5 h-5 text-teal-400" />
              </div>
              <div className="text-left">
                <h3 className="text-xl font-bold text-white leading-tight">
                  Add Your Mobile Number
                </h3>
                <p className="text-[11px] font-mono text-teal-400">
                  &gt; Quick profile update for {user?.name?.split(" ")[0] || "member"}
                </p>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-gray-300 leading-relaxed mb-5 text-left">
              Add your 10-digit mobile number for event updates, WhatsApp coordination, and Razorpay payment receipts.
            </p>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="text-left">
                <label className="block text-[11px] font-mono uppercase tracking-wider text-gray-400 mb-1.5">
                  Mobile Number (WhatsApp Preferred)
                </label>
                <div className="flex items-center rounded-xl bg-black/50 border border-gray-700 focus-within:border-teal-400 transition overflow-hidden">
                  <span className="px-3.5 py-3 text-sm font-mono text-teal-400 bg-teal-500/10 border-r border-gray-700 select-none">
                    +91
                  </span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    autoFocus
                    maxLength={10}
                    placeholder="9876543210"
                    value={phone}
                    onChange={(e) => {
                      setPhone(normalizeDigits(e.target.value));
                      if (error) setError("");
                    }}
                    required
                    className="w-full px-3.5 py-3 bg-transparent text-white text-sm sm:text-base font-mono tracking-wider focus:outline-none placeholder:text-gray-600"
                  />
                </div>
                {error && <p className="text-red-400 text-xs font-mono mt-1.5">{error}</p>}
              </div>

              <div className="flex items-center gap-2 text-[11px] text-gray-400 bg-teal-950/20 border border-teal-500/20 rounded-xl p-2.5">
                <ShieldCheck className="w-4 h-4 text-teal-400 flex-shrink-0" />
                <span className="text-left">
                  Safe &amp; private — used only for DSC event coordination and payment verification.
                </span>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-3 bg-gradient-to-r from-teal-400 to-cyan-400 hover:from-teal-300 hover:to-cyan-300 text-black font-bold font-mono uppercase tracking-wider rounded-xl transition shadow-[0_0_20px_rgba(20,184,166,0.3)] disabled:opacity-60 cursor-pointer text-sm"
                >
                  {submitting ? "Saving..." : "Save Number"}
                </button>
                <button
                  type="button"
                  onClick={handleDismiss}
                  className="sm:w-28 py-3 rounded-xl bg-gray-800/80 hover:bg-gray-700 text-gray-300 font-mono text-xs transition cursor-pointer"
                >
                  Later
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
