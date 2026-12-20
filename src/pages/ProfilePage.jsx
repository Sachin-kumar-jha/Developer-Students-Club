import { useEffect, useState, useRef, useCallback } from "react";
import { useDispatch, useSelector } from "react-redux";
import { fetchRegistrations, clearRegistrationError, updatePaymentStatus } from "../redux/slices/registrationSlice";
import { fetchAttendance, markAttendance, fetchMyAttendance, clearLastScanResult } from "../redux/slices/attendanceSlice";
import { fetchEvents } from "../redux/slices/eventSlice";
import { setUser } from "../redux/slices/authSlice";
import { Link, useParams } from "react-router-dom";
import { toast } from "react-toastify";
import { motion, AnimatePresence } from "framer-motion";
import { User, Mail, Phone, Laptop, Shield, Calendar, Users, Code2, GraduationCap, UserPlus, Link2, QrCode, ScanLine, CheckCircle, XCircle, Download, Clock, MessageCircle, ExternalLink, Award, Trophy, RefreshCw, Settings } from "lucide-react";
import axios from "axios";
import QRCode from "qrcode";
import { Html5Qrcode } from "html5-qrcode";
import { jsPDF } from "jspdf";
import ManagePositions from "../components/Admin/ManagePositions";
import ManageCertificates from "../components/Admin/ManageCertificates";
import MyCertificates from "../components/Student/MyCertificates";
import EventVolunteerManager from "../components/Event/EventVolunteerManager";

export default function ProfilePage() {
  const dispatch = useDispatch();
  const { userId } = useParams();
  const { user } = useSelector((state) => state.auth);

  const { registrations, loading, error } = useSelector((state) => state.registrations);
  const { memberRecords, ordinaryRecords, totalMembers, totalOrdinary, myRecords, myTotal, myUserType } = useSelector((state) => state.attendance);
  const { events } = useSelector((state) => state.events);

  const [activeTab, setActiveTab] = useState("registrations"); // "registrations" or "team" or "attendance"
  const [teamMembers, setTeamMembers] = useState([]);
  const [loadingTeam, setLoadingTeam] = useState(false);
  const [showAddEditModal, setShowAddEditModal] = useState(false);
  const [editingMember, setEditingMember] = useState(null); // null for add mode, member object for edit mode
  
  // Profile editing state
  const [profileData, setProfileData] = useState(null);
  const [teamMemberData, setTeamMemberData] = useState(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [showEditProfileModal, setShowEditProfileModal] = useState(false);

  // Edit Profile Form States
  const [profileForm, setProfileForm] = useState({
    name: "",
    email: "",
    phone: "",
    rollno: "",
    branch: "",
    year: "",
    linkedinUrl: "",
  });
  const [profileImageFile, setProfileImageFile] = useState(null);
  const [profileImagePreview, setProfileImagePreview] = useState("");
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  // QR Code state
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState("");
  const [isDownloadingPDF, setIsDownloadingPDF] = useState(false);

  // Attendance state
  const [scannerActive, setScannerActive] = useState(false);
  const [attendanceType, setAttendanceType] = useState("meeting"); // "meeting" or "event"
  const [selectedEventId, setSelectedEventId] = useState("");
  const [attendanceFilter, setAttendanceFilter] = useState("all"); // "all", "member", "ordinary"
  const [attendanceDateFilter, setAttendanceDateFilter] = useState(new Date().toISOString().split("T")[0]);
  const [scanResult, setScanResult] = useState(null);
  const scannerRef = useRef(null);
  const html5QrCodeRef = useRef(null);

  // Event Registrations filter & Volunteer Performance leaderboard state (Admin)
  const [selectedRegistrationEventId, setSelectedRegistrationEventId] = useState("all");
  const [isSyncingPayments, setIsSyncingPayments] = useState(false);
  const [leaderboardEventId, setLeaderboardEventId] = useState("");
  const [leaderboardData, setLeaderboardData] = useState({ referralEnabled: false, leaderboard: [] });
  const [loadingLeaderboard, setLoadingLeaderboard] = useState(false);
  const [showManageVolunteersModal, setShowManageVolunteersModal] = useState(false);
  const [modalVolunteers, setModalVolunteers] = useState([]);

  const fetchProfile = async () => {
    setLoadingProfile(true);
    try {
      const response = await axios.get(`${import.meta.env.VITE_API_URL}/api/users/profile`, {
        withCredentials: true,
      });
      setProfileData(response.data?.user);
      setTeamMemberData(response.data?.teamMember);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load profile details");
    } finally {
      setLoadingProfile(false);
    }
  };

  const handleOpenEditProfile = () => {
    if (!profileData) return;
    setProfileForm({
      name: profileData.name || "",
      email: profileData.email || "",
      phone: profileData.phone || "",
      rollno: profileData.rollno || "",
      branch: profileData.branch || "",
      year: profileData.year || "",
      linkedinUrl: teamMemberData?.linkedinUrl || "",
    });
    setProfileImageFile(null);
    setProfileImagePreview(teamMemberData?.profileImage || "");
    setShowEditProfileModal(true);
  };

  const handleProfileImageChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setProfileImageFile(file);
      setProfileImagePreview(URL.createObjectURL(file));
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    const digitsOnly = String(profileForm.phone || "").replace(/\D/g, "");
    const normalizedPhone =
      digitsOnly.length === 12 && digitsOnly.startsWith("91")
        ? digitsOnly.slice(2)
        : digitsOnly.length === 11 && digitsOnly.startsWith("0")
        ? digitsOnly.slice(1)
        : digitsOnly;

    if (normalizedPhone && !/^[6-9]\d{9}$/.test(normalizedPhone)) {
      toast.error("Please enter a valid 10-digit Indian mobile number");
      return;
    }

    setIsSavingProfile(true);

    const payload = new FormData();
    Object.entries({ ...profileForm, phone: normalizedPhone }).forEach(([key, value]) => {
      payload.append(key, value);
    });

    if (profileImageFile) {
      payload.append("profileImage", profileImageFile);
    }

    try {
      const res = await axios.put(
        `${import.meta.env.VITE_API_URL}/api/users/profile`,
        payload,
        {
          withCredentials: true,
          headers: { "Content-Type": "multipart/form-data" },
        }
      );
      toast.success(res.data?.message || "Profile updated successfully");
      setProfileData(res.data?.user);
      setTeamMemberData(res.data?.teamMember);
      
      // Update Redux user
      dispatch(setUser({
        ...user,
        name: res.data.user.name,
        email: res.data.user.email,
        phone: res.data.user.phone || "",
      }));

      setShowEditProfileModal(false);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save profile");
    } finally {
      setIsSavingProfile(false);
    }
  };
  
  // Modal form states
  const [modalForm, setModalForm] = useState({
    name: "",
    role: "Team Member",
    branch: "",
    year: "",
    linkedinUrl: "",
    order: "0",
  });
  const [modalImage, setModalImage] = useState(null);
  const [modalImagePreview, setModalImagePreview] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const fetchTeamMembers = async () => {
    setLoadingTeam(true);
    try {
      const response = await axios.get(`${import.meta.env.VITE_API_URL}/api/team`);
      setTeamMembers(response.data?.data || []);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load team members");
    } finally {
      setLoadingTeam(false);
    }
  };

  const handleOpenAddModal = () => {
    setEditingMember(null);
    setModalForm({
      name: "",
      role: "Team Member",
      branch: "",
      year: "",
      linkedinUrl: "",
      order: "0",
    });
    setModalImage(null);
    setModalImagePreview("");
    setShowAddEditModal(true);
  };

  const handleOpenEditModal = (member) => {
    setEditingMember(member);
    setModalForm({
      name: member.name || "",
      role: member.role || "Team Member",
      branch: member.branch || "",
      year: member.year || "",
      linkedinUrl: member.linkedinUrl || "",
      order: String(member.order || 0),
    });
    setModalImage(null);
    setModalImagePreview(member.profileImage || "");
    setShowAddEditModal(true);
  };

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setModalImage(file);
      setModalImagePreview(URL.createObjectURL(file));
    }
  };

  const handleSaveMember = async (e) => {
    e.preventDefault();
    if (!editingMember && !modalImage) {
      toast.error("Profile image is required for new team members");
      return;
    }

    setIsSaving(true);
    const payload = new FormData();
    Object.entries(modalForm).forEach(([key, value]) => payload.append(key, value));
    if (modalImage) {
      payload.append("profileImage", modalImage);
    }

    try {
      if (editingMember) {
        // Update
        const res = await axios.put(
          `${import.meta.env.VITE_API_URL}/api/team/${editingMember._id}`,
          payload,
          {
            withCredentials: true,
            headers: { "Content-Type": "multipart/form-data" },
          }
        );
        toast.success(res.data?.message || "Team member updated successfully");
      } else {
        // Create
        const res = await axios.post(
          `${import.meta.env.VITE_API_URL}/api/team`,
          payload,
          {
            withCredentials: true,
            headers: { "Content-Type": "multipart/form-data" },
          }
        );
        toast.success(res.data?.message || "Team member added successfully");
      }
      setShowAddEditModal(false);
      fetchTeamMembers();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save team member");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteMember = async (id) => {
    if (!window.confirm("Are you sure you want to delete this team member?")) return;
    try {
      const res = await axios.delete(
        `${import.meta.env.VITE_API_URL}/api/team/${id}`,
        { withCredentials: true }
      );
      toast.success(res.data?.message || "Team member deleted successfully");
      fetchTeamMembers();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to delete team member");
    }
  };

  useEffect(() => {
    if (user && user.role === "admin" && activeTab === "team") {
      fetchTeamMembers();
    }
  }, [user, activeTab]);

  useEffect(() => {
    if (user) {
      const role = user.role;
      dispatch(fetchRegistrations({ userId, role }));
    }
  }, [dispatch, user, userId]);

  useEffect(() => {
    if (user) {
      fetchProfile();
    }
  }, [user]);

  useEffect(() => {
    if (error) {
      toast.error(error);
      dispatch(clearRegistrationError());
    }
  }, [error, dispatch]);

  const handlePaymentStatus = async (registrationId, paymentStatus) => {
    const result = await dispatch(updatePaymentStatus({ registrationId, paymentStatus }));

    if (updatePaymentStatus.fulfilled.match(result)) {
      toast.success(`Payment ${paymentStatus}`);
      dispatch(fetchRegistrations({ userId, role: user.role }));
    } else {
      toast.error(result.payload || "Failed to update payment status");
    }
  };

  const handleSyncRazorpayPayments = async () => {
    if (isSyncingPayments) return;
    setIsSyncingPayments(true);
    try {
      const body =
        selectedRegistrationEventId && selectedRegistrationEventId !== "all"
          ? { eventId: selectedRegistrationEventId }
          : {};
      const res = await axios.post(
        `${import.meta.env.VITE_API_URL}/api/registration/reconcile-payments`,
        body,
        { withCredentials: true }
      );
      const count = res.data?.recoveredCount || 0;
      if (count > 0) {
        toast.success(`Recovered ${count} missing Razorpay registration(s)!`);
      } else {
        toast.info(res.data?.message || "All captured Razorpay payments are already synced.");
      }
      dispatch(fetchRegistrations({ userId, role: user.role }));
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to sync Razorpay payments");
    } finally {
      setIsSyncingPayments(false);
    }
  };

  // Generate QR code for the user
  useEffect(() => {
    if (user?.id) {
      const qrData = `dsc-attendance::${user.id}`;
      QRCode.toDataURL(qrData, {
        width: 280,
        margin: 2,
        color: { dark: "#0f172a", light: "#ffffff" }, // High contrast dark slate on white
        errorCorrectionLevel: "H", // High error correction — works even if QR is partially damaged
      })
        .then(setQrCodeDataUrl)
        .catch((err) => console.error("QR generation failed:", err));
    }
  }, [user?.id]);

  // Fetch events for admin registrations & attendance dropdowns
  useEffect(() => {
    if (user?.role === "admin" && (activeTab === "attendance" || activeTab === "registrations")) {
      dispatch(fetchEvents());
    }
    if (user?.role === "admin" && activeTab === "attendance") {
      dispatch(fetchAttendance({ type: attendanceFilter, date: attendanceDateFilter }));
    }
  }, [user, activeTab, attendanceFilter, attendanceDateFilter, dispatch]);

  const effectiveLeaderboardEventId =
    (attendanceType === "event" && selectedEventId) ? selectedEventId : leaderboardEventId;

  const fetchEventLeaderboard = useCallback(async (evtId) => {
    if (!evtId) {
      setLeaderboardData({ referralEnabled: false, leaderboard: [] });
      return;
    }
    setLoadingLeaderboard(true);
    try {
      const res = await axios.get(
        `${import.meta.env.VITE_API_URL}/api/events/${evtId}/leaderboard`,
        { withCredentials: true }
      );
      setLeaderboardData({
        referralEnabled: Boolean(res.data?.referralEnabled),
        leaderboard: res.data?.leaderboard || [],
      });
    } catch {
      setLeaderboardData({ referralEnabled: false, leaderboard: [] });
    } finally {
      setLoadingLeaderboard(false);
    }
  }, []);

  useEffect(() => {
    if (user?.role === "admin" && activeTab === "attendance" && effectiveLeaderboardEventId) {
      fetchEventLeaderboard(effectiveLeaderboardEventId);
    }
  }, [user, activeTab, effectiveLeaderboardEventId, fetchEventLeaderboard]);

  // Fetch user's own attendance
  useEffect(() => {
    if (user && user.role !== "admin") {
      dispatch(fetchMyAttendance());
    }
  }, [user, dispatch]);

  const isProcessingScanRef = useRef(false);

  // QR Scanner functions
  const startScanner = useCallback(async () => {
    if (html5QrCodeRef.current) return;

    try {
      const html5QrCode = new Html5Qrcode("qr-reader");
      html5QrCodeRef.current = html5QrCode;
      isProcessingScanRef.current = false;

      await html5QrCode.start(
        { facingMode: "environment" },
        {
          fps: 30,            // High FPS for fast scanning
          qrbox: { width: 250, height: 250 },
          aspectRatio: 1.0,
          disableFlip: false,
        },
        async (decodedText) => {
          if (isProcessingScanRef.current) return;

          // Parse QR data
          if (!decodedText.startsWith("dsc-attendance::")) {
            isProcessingScanRef.current = true;
            setScanResult({ success: false, message: "Invalid QR code — not a DSC attendance QR" });
            setTimeout(() => {
              isProcessingScanRef.current = false;
              setScanResult(null);
            }, 2500);
            return;
          }

          isProcessingScanRef.current = true;
          const scannedUserId = decodedText.replace("dsc-attendance::", "");

          // Mark attendance
          const payload = { userId: scannedUserId };
          if (attendanceType === "event" && selectedEventId) {
            payload.type = "event";
            payload.eventId = selectedEventId;
          } else {
            payload.type = "meeting";
          }

          try {
            const result = await dispatch(markAttendance(payload)).unwrap();
            setScanResult({ success: true, message: result.message, user: result.user });
            toast.success(result.message);
            // Refresh attendance list
            dispatch(fetchAttendance({ type: attendanceFilter, date: attendanceDateFilter }));
          } catch (err) {
            setScanResult({ success: false, message: err });
            toast.error(err);
          } finally {
            // Keep scanner open, wait 2.5s before allowing next scan
            setTimeout(() => {
              isProcessingScanRef.current = false;
              setScanResult(null);
            }, 2500);
          }
        },
        () => {} // Ignore scan failures (camera noise)
      );

      setScannerActive(true);
    } catch (err) {
      console.error("Scanner start failed:", err);
      toast.error("Camera access denied or scanner failed to start");
      setScannerActive(false);
    }
  }, [attendanceType, selectedEventId, dispatch, attendanceFilter, attendanceDateFilter]);

  const stopScanner = useCallback(async () => {
    if (html5QrCodeRef.current) {
      try {
        await html5QrCodeRef.current.stop();
      } catch {}
      html5QrCodeRef.current = null;
    }
    setScannerActive(false);
  }, []);

  // Cleanup scanner on unmount
  useEffect(() => {
    return () => {
      if (html5QrCodeRef.current) {
        try { html5QrCodeRef.current.stop(); } catch {}
        html5QrCodeRef.current = null;
      }
    };
  }, []);

  const downloadQR = () => {
    if (!qrCodeDataUrl) return;
    const link = document.createElement("a");
    link.download = `dsc-qr-${user?.name?.replace(/\s+/g, "_") || "code"}.png`;
    link.href = qrCodeDataUrl;
    link.click();
  };

  const downloadAllQRsPDF = async () => {
    try {
      setIsDownloadingPDF(true);
      toast.info("Generating QR codes PDF, please wait...");
      
      const response = await axios.get(`${import.meta.env.VITE_API_URL}/api/users/all`, {
        withCredentials: true,
      });

      if (!response.data?.success || !response.data?.users?.length) {
        toast.error("No registered users found");
        setIsDownloadingPDF(false);
        return;
      }

      const usersList = response.data.users;
      const doc = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
      });

      const cardWidth = 90;
      const cardHeight = 85;
      const spacingX = 10;
      const spacingY = 10;
      const margin = 10;
      const cardsPerPage = 6;

      for (let index = 0; index < usersList.length; index++) {
        const u = usersList[index];
        const pageIndex = index % cardsPerPage;

        if (index > 0 && pageIndex === 0) {
          doc.addPage();
        }

        const row = Math.floor(pageIndex / 2);
        const col = pageIndex % 2;
        const x = margin + col * (cardWidth + spacingX);
        const y = margin + row * (cardHeight + spacingY);

        // Card Border
        doc.setLineWidth(0.3);
        doc.setDrawColor(20, 184, 166);
        doc.rect(x, y, cardWidth, cardHeight);

        // Header Background block
        doc.setFillColor(15, 26, 36);
        doc.rect(x + 0.1, y + 0.1, cardWidth - 0.2, 10, "F");

        // Header Text
        doc.setFontSize(9);
        doc.setTextColor(20, 184, 166);
        doc.setFont("helvetica", "bold");
        doc.text("DEVELOPER STUDENTS CLUB", x + cardWidth / 2, y + 6.5, { align: "center" });

        // Generate QR code for this user
        const qrData = `dsc-attendance::${u._id}`;
        const qrDataUrl = await QRCode.toDataURL(qrData, {
          margin: 1,
          width: 200,
          color: { dark: "#0f172a", light: "#ffffff" }
        });

        // Draw QR code
        doc.addImage(qrDataUrl, "PNG", x + (cardWidth - 42) / 2, y + 13, 42, 42);

        // User Name
        doc.setFontSize(10);
        doc.setTextColor(15, 26, 36);
        doc.setFont("helvetica", "bold");
        const nameText = u.name || "N/A";
        doc.text(nameText.toUpperCase(), x + cardWidth / 2, y + 62, { align: "center", maxWidth: cardWidth - 8 });

        // Details (Roll, Branch, Year)
        doc.setFontSize(8);
        doc.setTextColor(70, 70, 70);
        doc.setFont("helvetica", "normal");
        const detailsText = `Roll: ${u.rollno || "N/A"} | ${u.branch || "N/A"}`;
        doc.text(detailsText, x + cardWidth / 2, y + 68, { align: "center" });

        // User Type
        doc.setFontSize(8);
        if (u.userType === "member") {
          doc.setTextColor(20, 184, 166);
          doc.setFont("helvetica", "bold");
          doc.text("★ CORE MEMBER", x + cardWidth / 2, y + 74, { align: "center" });
        } else {
          doc.setTextColor(100, 100, 100);
          doc.setFont("helvetica", "normal");
          doc.text("PARTICIPANT", x + cardWidth / 2, y + 74, { align: "center" });
        }
        
        // Footer small label
        doc.setFontSize(6);
        doc.setTextColor(150, 150, 150);
        doc.text(`ID: ${u._id}`, x + cardWidth / 2, y + 81, { align: "center" });
      }

      doc.save(`DSC_Users_QR_Codes_${new Date().toISOString().split("T")[0]}.pdf`);
      toast.success("PDF generated and downloaded successfully!");
    } catch (err) {
      console.error("PDF generation failed:", err);
      toast.error(err.response?.data?.message || "Failed to generate PDF");
    } finally {
      setIsDownloadingPDF(false);
    }
  };


  if (!user) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <motion.div
          className="text-center"
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5 }}
        >
          <div className="w-16 h-16 border-4 border-teal-400 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-gray-400 font-mono">Loading profile...</p>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-transparent py-12 px-4 sm:px-6 lg:px-8 relative">
      {/* Background Effects */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-20 left-10 w-96 h-96 bg-teal-500/20 rounded-full blur-3xl"></div>
        <div className="absolute bottom-20 right-10 w-96 h-96 bg-cyan-500/20 rounded-full blur-3xl"></div>
      </div>

      <div className="max-w-6xl mx-auto relative z-10">
        {/* Header Section */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="mb-8"
        >
          <h1 className="text-4xl md:text-5xl font-black text-white mb-2">
            {user.role === "admin" ? (
              <>
                <span className="text-teal-400">ADMIN</span> DASHBOARD
              </>
            ) : (
              <>
                MY <span className="text-teal-400">PROFILE</span>
              </>
            )}
          </h1>
          <p className="text-gray-500 font-mono text-sm">
            {user.role === "admin" ? "> System Administrator" : "> Member Dashboard"}
          </p>
        </motion.div>

        {/* Profile Card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.2 }}
          className="bg-gradient-to-br from-[#0F1A24]/90 to-black/90 backdrop-blur-md rounded-2xl p-8 mb-8 border-2 border-teal-500/30 shadow-2xl relative overflow-hidden"
        >
          {/* Corner Accents */}
          <div className="absolute top-0 left-0 w-20 h-20 border-t-2 border-l-2 border-teal-400/50"></div>
          <div className="absolute top-0 right-0 w-20 h-20 border-t-2 border-r-2 border-teal-400/50"></div>
          <div className="absolute bottom-0 left-0 w-20 h-20 border-b-2 border-l-2 border-teal-400/50"></div>
          <div className="absolute bottom-0 right-0 w-20 h-20 border-b-2 border-r-2 border-teal-400/50"></div>

          <div className="relative z-10">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-bold text-teal-400 flex items-center gap-2">
                <User className="w-6 h-6" />
                User Information
              </h2>
              <button
                onClick={handleOpenEditProfile}
                className="px-4 py-1.5 bg-teal-500/10 hover:bg-teal-500/20 border border-teal-500/30 text-teal-400 rounded-lg text-xs font-bold transition flex items-center gap-1 cursor-pointer"
              >
                Edit Profile
              </button>
            </div>

            <div className="flex flex-col md:flex-row gap-8 items-start">
              {teamMemberData && (
                <div className="flex flex-col items-center gap-3 flex-shrink-0 mx-auto md:mx-0">
                  <div className="w-32 h-32 rounded-full overflow-hidden border-2 border-teal-400/50 bg-gray-900 shadow-lg">
                    <img
                      src={teamMemberData.profileImage}
                      alt="Profile"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  {teamMemberData.role && (
                    <span className="px-3 py-1 bg-teal-500/20 border border-teal-500/30 rounded-full text-teal-400 text-xs font-mono font-semibold">
                      {teamMemberData.role}
                    </span>
                  )}
                </div>
              )}

              <div className="flex-1 w-full grid grid-cols-1 md:grid-cols-2 gap-6">
                <motion.div
                  whileHover={{ x: 5 }}
                  className="flex items-center gap-4 p-4 bg-black/40 rounded-lg border border-teal-500/20"
                >
                  <div className="w-12 h-12 bg-teal-500/20 rounded-lg flex items-center justify-center">
                    <User className="w-6 h-6 text-teal-400" />
                  </div>
                  <div>
                    <p className="text-gray-500 text-sm font-mono">Name</p>
                    <p className="text-white font-semibold">{profileData?.name || user.name}</p>
                  </div>
                </motion.div>

                <motion.div
                  whileHover={{ x: 5 }}
                  className="flex items-center gap-4 p-4 bg-black/40 rounded-lg border border-teal-500/20"
                >
                  <div className="w-12 h-12 bg-cyan-500/20 rounded-lg flex items-center justify-center">
                    <Mail className="w-6 h-6 text-cyan-400" />
                  </div>
                  <div>
                    <p className="text-gray-500 text-sm font-mono">Email</p>
                    <p className="text-white font-semibold break-all">{profileData?.email || user.email}</p>
                  </div>
                </motion.div>

                <motion.div
                  whileHover={{ x: 5 }}
                  className="flex items-center gap-4 p-4 bg-black/40 rounded-lg border border-teal-500/20"
                >
                  <div className="w-12 h-12 bg-emerald-500/20 rounded-lg flex items-center justify-center shrink-0">
                    <Phone className="w-6 h-6 text-emerald-400" />
                  </div>
                  <div>
                    <p className="text-gray-500 text-sm font-mono">Mobile Number</p>
                    <p className="text-white font-semibold">
                      {profileData?.phone || user.phone ? `+91 ${profileData?.phone || user.phone}` : (
                        <span className="text-amber-400 text-sm font-mono">Not added yet</span>
                      )}
                    </p>
                  </div>
                </motion.div>

                <motion.div
                  whileHover={{ x: 5 }}
                  className="flex items-center gap-4 p-4 bg-black/40 rounded-lg border border-teal-500/20"
                >
                  <div className="w-12 h-12 bg-purple-500/20 rounded-lg flex items-center justify-center">
                    <Shield className="w-6 h-6 text-purple-400" />
                  </div>
                  <div>
                    <p className="text-gray-500 text-sm font-mono">Role</p>
                    <p className="text-white font-semibold uppercase">{profileData?.role || user.role}</p>
                  </div>
                </motion.div>

                {profileData?.rollno && (
                  <motion.div
                    whileHover={{ x: 5 }}
                    className="flex items-center gap-4 p-4 bg-black/40 rounded-lg border border-teal-500/20"
                  >
                    <div className="w-12 h-12 bg-yellow-500/20 rounded-lg flex items-center justify-center">
                      <GraduationCap className="w-6 h-6 text-yellow-400" />
                    </div>
                    <div>
                      <p className="text-gray-500 text-sm font-mono">Roll Number</p>
                      <p className="text-white font-semibold">{profileData.rollno}</p>
                    </div>
                  </motion.div>
                )}

                {profileData?.branch && (
                  <motion.div
                    whileHover={{ x: 5 }}
                    className="flex items-center gap-4 p-4 bg-black/40 rounded-lg border border-teal-500/20"
                  >
                    <div className="w-12 h-12 bg-blue-500/20 rounded-lg flex items-center justify-center">
                      <Code2 className="w-6 h-6 text-blue-400" />
                    </div>
                    <div>
                      <p className="text-gray-500 text-sm font-mono">Branch</p>
                      <p className="text-white font-semibold">{profileData.branch}</p>
                    </div>
                  </motion.div>
                )}

                {profileData?.year && (
                  <motion.div
                    whileHover={{ x: 5 }}
                    className="flex items-center gap-4 p-4 bg-black/40 rounded-lg border border-teal-500/20"
                  >
                    <div className="w-12 h-12 bg-pink-500/20 rounded-lg flex items-center justify-center">
                      <Calendar className="w-6 h-6 text-pink-400" />
                    </div>
                    <div>
                      <p className="text-gray-500 text-sm font-mono">Year</p>
                      <p className="text-white font-semibold">{profileData.year}</p>
                    </div>
                  </motion.div>
                )}

                {teamMemberData?.linkedinUrl && (
                  <motion.div
                    whileHover={{ x: 5 }}
                    className="flex items-center gap-4 p-4 bg-black/40 rounded-lg border border-teal-500/20"
                  >
                    <div className="w-12 h-12 bg-blue-600/20 rounded-lg flex items-center justify-center">
                      <Link2 className="w-6 h-6 text-blue-400" />
                    </div>
                    <div>
                      <p className="text-gray-500 text-sm font-mono">LinkedIn Profile</p>
                      <a
                        href={teamMemberData.linkedinUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-teal-400 font-semibold hover:underline truncate block max-w-[200px]"
                      >
                        {teamMemberData.linkedinUrl}
                      </a>
                    </div>
                  </motion.div>
                )}

                {user.role === "admin" && (
                  <motion.div
                    whileHover={{ x: 5 }}
                    className="flex items-center gap-4 p-4 bg-black/40 rounded-lg border border-teal-500/20"
                  >
                    <div className="w-12 h-12 bg-green-500/20 rounded-lg flex items-center justify-center">
                      <Users className="w-6 h-6 text-green-400" />
                    </div>
                    <div>
                      <p className="text-gray-500 text-sm font-mono">Total Registrations</p>
                      <p className="text-white font-semibold text-2xl">{registrations.length}</p>
                    </div>
                  </motion.div>
                )}

                {user.role === "admin" && (
                  <Link
                    to="/team-signup"
                    className="flex items-center gap-4 p-4 bg-teal-500/10 rounded-lg border border-teal-500/30 hover:border-teal-300 transition"
                  >
                    <div className="w-12 h-12 bg-teal-500/20 rounded-lg flex items-center justify-center">
                      <UserPlus className="w-6 h-6 text-teal-400" />
                    </div>
                    <div>
                      <p className="text-gray-500 text-sm font-mono">Team Invite Link</p>
                      <p className="text-white font-semibold">Open Team Member Signup</p>
                    </div>
                  </Link>
                )}
              </div>
            </div>
          </div>
        </motion.div>

        {/* QR Code Section */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.3 }}
          className="bg-gradient-to-br from-[#0F1A24]/90 to-black/90 backdrop-blur-md rounded-2xl p-8 mb-8 border-2 border-teal-500/30 shadow-2xl relative overflow-hidden"
        >
          <div className="absolute top-0 left-0 w-16 h-16 border-t-2 border-l-2 border-teal-400/50"></div>
          <div className="absolute bottom-0 right-0 w-16 h-16 border-b-2 border-r-2 border-teal-400/50"></div>

          <div className="relative z-10">
            <h2 className="text-2xl font-bold text-teal-400 flex items-center gap-2 mb-6">
              <QrCode className="w-6 h-6" />
              Your Attendance QR Code
            </h2>

            <div className="flex flex-col md:flex-row items-center gap-8">
              {qrCodeDataUrl ? (
                <div className="flex flex-col items-center gap-4">
                  <div className="p-4 bg-white rounded-2xl border border-teal-500/30 shadow-[0_0_30px_rgba(20,184,166,0.15)]">
                    <img
                      src={qrCodeDataUrl}
                      alt="Your QR Code"
                      className="w-56 h-56 rounded-lg"
                    />
                  </div>
                  <button
                    onClick={downloadQR}
                    className="flex items-center gap-2 px-5 py-2.5 bg-teal-500/10 hover:bg-teal-500/20 border border-teal-500/30 text-teal-400 rounded-lg text-sm font-bold transition cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Download QR Code
                  </button>
                </div>
              ) : (
                <div className="w-56 h-56 rounded-lg bg-teal-500/5 border border-teal-500/20 flex items-center justify-center">
                  <div className="w-10 h-10 border-4 border-teal-400 border-t-transparent rounded-full animate-spin"></div>
                </div>
              )}

              <div className="flex-1 text-center md:text-left">
                <p className="text-gray-400 text-sm font-mono mb-3">
                  An admin will scan this QR code to mark your attendance.
                </p>
                <p className="text-gray-500 text-xs font-mono">
                  This QR code is linked to your unique ID — do not share it with anyone.
                </p>
                <div className="mt-4 px-4 py-2 bg-teal-500/10 border border-teal-500/20 rounded-lg inline-block">
                  <p className="text-teal-400 text-xs font-mono font-bold">
                    {profileData?.userType === "member" ? "🌟 CORE MEMBER" : "👤 REGISTERED USER"}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Admin Navigation Tabs */}
        {user.role === "admin" && (
          <div className="flex gap-6 border-b border-teal-500/20 mb-8 pb-1">
            <button
              onClick={() => setActiveTab("registrations")}
              className={`pb-3 px-2 font-bold font-mono tracking-wider transition relative text-sm ${
                activeTab === "registrations" ? "text-teal-400" : "text-gray-500 hover:text-gray-300"
              }`}
            >
              REGISTRATIONS
              {activeTab === "registrations" && (
                <motion.div
                  layoutId="activeTabIndicator"
                  className="absolute bottom-0 left-0 right-0 h-[2px] bg-teal-400"
                />
              )}
            </button>
            <button
              onClick={() => setActiveTab("team")}
              className={`pb-3 px-2 font-bold font-mono tracking-wider transition relative text-sm ${
                activeTab === "team" ? "text-teal-400" : "text-gray-500 hover:text-gray-300"
              }`}
            >
              MANAGE TEAM
              {activeTab === "team" && (
                <motion.div
                  layoutId="activeTabIndicator"
                  className="absolute bottom-0 left-0 right-0 h-[2px] bg-teal-400"
                />
              )}
            </button>
            <button
              onClick={() => { stopScanner(); setActiveTab("attendance"); }}
              className={`pb-3 px-2 font-bold font-mono tracking-wider transition relative text-sm ${
                activeTab === "attendance" ? "text-teal-400" : "text-gray-500 hover:text-gray-300"
              }`}
            >
              ATTENDANCE
              {activeTab === "attendance" && (
                <motion.div
                  layoutId="activeTabIndicator"
                  className="absolute bottom-0 left-0 right-0 h-[2px] bg-teal-400"
                />
              )}
            </button>
            <button
              onClick={() => { stopScanner(); setActiveTab("positions"); }}
              className={`pb-3 px-2 font-bold font-mono tracking-wider transition relative text-sm ${
                activeTab === "positions" ? "text-teal-400" : "text-gray-500 hover:text-gray-300"
              }`}
            >
              POSITIONS
              {activeTab === "positions" && (
                <motion.div
                  layoutId="activeTabIndicator"
                  className="absolute bottom-0 left-0 right-0 h-[2px] bg-teal-400"
                />
              )}
            </button>
            <button
              onClick={() => { stopScanner(); setActiveTab("certificates"); }}
              className={`pb-3 px-2 font-bold font-mono tracking-wider transition relative text-sm flex items-center gap-1.5 ${
                activeTab === "certificates" ? "text-teal-400" : "text-gray-500 hover:text-gray-300"
              }`}
            >
              <Award className="w-4 h-4 text-teal-400" />
              CERTIFICATES
              {activeTab === "certificates" && (
                <motion.div
                  layoutId="activeTabIndicator"
                  className="absolute bottom-0 left-0 right-0 h-[2px] bg-teal-400"
                />
              )}
            </button>
          </div>
        )}

        {/* Student Navigation Tabs */}
        {user.role !== "admin" && (
          <div className="flex gap-6 border-b border-teal-500/20 mb-8 pb-1">
            <button
              onClick={() => setActiveTab("registrations")}
              className={`pb-3 px-2 font-bold font-mono tracking-wider transition relative text-sm ${
                activeTab === "registrations" ? "text-teal-400" : "text-gray-500 hover:text-gray-300"
              }`}
            >
              YOUR EVENTS
              {activeTab === "registrations" && (
                <motion.div
                  layoutId="activeTabIndicator"
                  className="absolute bottom-0 left-0 right-0 h-[2px] bg-teal-400"
                />
              )}
            </button>
            <button
              onClick={() => setActiveTab("certificates")}
              className={`pb-3 px-2 font-bold font-mono tracking-wider transition relative text-sm flex items-center gap-1.5 ${
                activeTab === "certificates" ? "text-teal-400" : "text-gray-500 hover:text-gray-300"
              }`}
            >
              <Award className="w-4 h-4 text-teal-400" />
              YOUR CERTIFICATES
              {activeTab === "certificates" && (
                <motion.div
                  layoutId="activeTabIndicator"
                  className="absolute bottom-0 left-0 right-0 h-[2px] bg-teal-400"
                />
              )}
            </button>
          </div>
        )}

        {/* Registrations Section */}
        {activeTab === "registrations" && (() => {
          const filteredRegistrations =
            user.role === "admin" && selectedRegistrationEventId !== "all"
              ? registrations.filter(
                  (r) => String(r.eventId?._id || r.eventId) === String(selectedRegistrationEventId)
                )
              : registrations;

          const laptopYesCount = filteredRegistrations.filter((r) => r.hasLaptop === true).length;
          const laptopNoCount = filteredRegistrations.filter((r) => r.hasLaptop === false).length;
          const laptopUnansweredCount = filteredRegistrations.length - laptopYesCount - laptopNoCount;
          const answeredTotal = laptopYesCount + laptopNoCount;
          const laptopYesPct = answeredTotal > 0 ? Math.round((laptopYesCount / answeredTotal) * 100) : 0;
          const laptopNoPct = answeredTotal > 0 ? Math.round((laptopNoCount / answeredTotal) * 100) : 0;

          return (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.4 }}
          >
            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-4 mb-6">
              <h2 className="text-2xl sm:text-3xl font-black text-white flex items-center gap-3">
                <Code2 className="w-7 h-7 sm:w-8 sm:h-8 text-teal-400 shrink-0" />
                {user.role === "admin" ? "ALL REGISTRATIONS" : "YOUR EVENTS"}
              </h2>
              <div className="flex flex-wrap items-center gap-3">
                {user.role === "admin" && (
                  <>
                    <div className="flex items-center gap-2 w-full sm:w-auto">
                      <label className="text-gray-400 text-xs font-mono uppercase shrink-0">Event:</label>
                      <select
                        value={selectedRegistrationEventId}
                        onChange={(e) => setSelectedRegistrationEventId(e.target.value)}
                        className="flex-1 sm:flex-none px-3 py-2 bg-[#0F1A24] border border-teal-500/30 rounded-lg text-white text-xs font-mono focus:outline-none focus:border-teal-400 max-w-xs"
                      >
                        <option value="all">All Events</option>
                        {events.map((evt) => (
                          <option key={evt._id} value={evt._id}>
                            {evt.title}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={handleSyncRazorpayPayments}
                      disabled={isSyncingPayments}
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-xs font-mono font-bold transition disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isSyncingPayments ? "animate-spin" : ""}`} />
                      <span>{isSyncingPayments ? "Syncing..." : "Sync Razorpay Payments"}</span>
                    </button>
                  </>
                )}
                {!loading && filteredRegistrations.length > 0 && (
                  <div className="px-4 py-2 bg-teal-500/20 border border-teal-500/30 rounded-lg">
                    <span className="text-teal-400 font-bold font-mono">{filteredRegistrations.length}</span>
                    <span className="text-gray-400 ml-2 text-sm">Total</span>
                  </div>
                )}
              </div>
            </div>

            {user.role === "admin" && !loading && filteredRegistrations.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
                <div className="flex items-center justify-between p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-emerald-500/20 flex items-center justify-center">
                      <Laptop className="w-5 h-5 text-emerald-400" />
                    </div>
                    <div>
                      <p className="text-xs font-mono uppercase text-emerald-300/80">Have Laptop (Yes)</p>
                      <p className="text-xl font-black text-emerald-300">{laptopYesCount}</p>
                    </div>
                  </div>
                  <span className="text-xs font-mono font-bold text-emerald-400 bg-emerald-500/15 px-2.5 py-1 rounded-full">
                    {laptopYesPct}%
                  </span>
                </div>
                <div className="flex items-center justify-between p-4 rounded-xl bg-amber-500/10 border border-amber-500/30">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-amber-500/20 flex items-center justify-center">
                      <Laptop className="w-5 h-5 text-amber-400" />
                    </div>
                    <div>
                      <p className="text-xs font-mono uppercase text-amber-300/80">No Laptop (No)</p>
                      <p className="text-xl font-black text-amber-300">{laptopNoCount}</p>
                    </div>
                  </div>
                  <span className="text-xs font-mono font-bold text-amber-400 bg-amber-500/15 px-2.5 py-1 rounded-full">
                    {laptopNoPct}%
                  </span>
                </div>
                <div className="flex items-center justify-between p-4 rounded-xl bg-gray-800/40 border border-gray-600/30">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-gray-700/40 flex items-center justify-center">
                      <Clock className="w-5 h-5 text-gray-400" />
                    </div>
                    <div>
                      <p className="text-xs font-mono uppercase text-gray-400">Not Answered</p>
                      <p className="text-xl font-black text-gray-200">{laptopUnansweredCount}</p>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono text-gray-400">
                    of {filteredRegistrations.length}
                  </span>
                </div>
              </div>
            )}

            {loading ? (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="bg-[#0F1A24]/80 backdrop-blur-md rounded-xl p-12 border border-teal-500/20 text-center"
              >
                <div className="w-16 h-16 border-4 border-teal-400 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
                <p className="text-gray-400 font-mono">Loading registrations...</p>
              </motion.div>
            ) : filteredRegistrations.length > 0 ? (
              user.role === "admin" ? (
                <div className="bg-gradient-to-br from-[#0F1A24]/90 to-black/90 backdrop-blur-md rounded-2xl border border-teal-500/30 shadow-2xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="bg-[#0F1A24] border-b border-teal-500/20 text-xs font-mono uppercase text-gray-400">
                          <th className="py-3.5 px-4">Student</th>
                          <th className="py-3.5 px-4">Mobile</th>
                          <th className="py-3.5 px-4">Academic Info</th>
                          <th className="py-3.5 px-4">Event</th>
                          <th className="py-3.5 px-4">Laptop</th>
                          <th className="py-3.5 px-4">Payment</th>
                          <th className="py-3.5 px-4">Volunteer Referral Code</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-teal-500/10">
                        {filteredRegistrations.map((r) => (
                          <tr key={r._id} className="hover:bg-teal-500/[0.03] transition align-top">
                            <td className="py-4 px-4">
                              <p className="text-white font-bold">{r.userId?.name}</p>
                              <p className="text-gray-400 text-xs flex items-center gap-1 mt-0.5">
                                <Mail className="w-3 h-3" />
                                {r.userId?.email}
                              </p>
                            </td>
                            <td className="py-4 px-4 whitespace-nowrap">
                              {r.phone || r.userId?.phone ? (
                                <a
                                  href={`tel:${r.phone || r.userId?.phone}`}
                                  className="inline-flex items-center gap-1 text-emerald-300 hover:text-emerald-200 font-mono text-xs"
                                >
                                  <Phone className="w-3 h-3" />
                                  {r.phone || r.userId?.phone}
                                </a>
                              ) : (
                                <span className="text-gray-500 font-mono text-xs">—</span>
                              )}
                            </td>
                            <td className="py-4 px-4">
                              <div className="flex flex-wrap gap-1.5">
                                <span className="px-2.5 py-0.5 bg-cyan-500/20 border border-cyan-500/30 rounded-full text-cyan-400 text-xs font-mono">
                                  Roll: {r.userId?.rollno}
                                </span>
                                <span className="px-2.5 py-0.5 bg-purple-500/20 border border-purple-500/30 rounded-full text-purple-400 text-xs font-mono">
                                  {r.userId?.branch}
                                </span>
                                <span className="px-2.5 py-0.5 bg-blue-500/20 border border-blue-500/30 rounded-full text-blue-400 text-xs font-mono">
                                  Year {r.userId?.year}
                                </span>
                              </div>
                            </td>
                            <td className="py-4 px-4">
                              <p className="text-teal-400 font-bold">{r.eventId?.title}</p>
                              <div className="flex items-center gap-1.5 text-gray-400 text-xs mt-1">
                                <Calendar className="w-3.5 h-3.5" />
                                <span>
                                  {new Date(r.eventId?.startDate).toLocaleDateString("en-US", {
                                    month: "short",
                                    day: "numeric",
                                    year: "numeric",
                                  })}
                                </span>
                                <span className="text-teal-400">→</span>
                                <span>
                                  {new Date(r.eventId?.endDate).toLocaleDateString("en-US", {
                                    month: "short",
                                    day: "numeric",
                                    year: "numeric",
                                  })}
                                </span>
                              </div>
                            </td>
                            <td className="py-4 px-4 whitespace-nowrap">
                              {r.hasLaptop === true ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-mono text-xs font-bold">
                                  <Laptop className="w-3 h-3" />
                                  Yes
                                </span>
                              ) : r.hasLaptop === false ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-300 font-mono text-xs font-bold">
                                  <Laptop className="w-3 h-3" />
                                  No
                                </span>
                              ) : (
                                <span className="text-gray-500 font-mono text-xs">—</span>
                              )}
                            </td>
                            <td className="py-4 px-4">
                              <p className="text-gray-300 text-xs font-mono">
                                Rs. {r.amount || r.eventId?.fee || 0} •{" "}
                                <span
                                  className={`font-semibold capitalize ${
                                    r.paymentStatus === "approved"
                                      ? "text-green-400"
                                      : r.paymentStatus === "pending"
                                      ? "text-yellow-400"
                                      : r.paymentStatus === "rejected"
                                      ? "text-red-400"
                                      : "text-gray-400"
                                  }`}
                                >
                                  {r.paymentStatus || "free"}
                                </span>
                              </p>
                              {r.razorpayPaymentId && (
                                <div className="mt-1.5 text-[10px] font-mono text-gray-400 bg-teal-950/15 border border-teal-500/20 rounded p-1.5">
                                  <div>Order: <span className="text-gray-300">{r.razorpayOrderId}</span></div>
                                  <div>Pay: <span className="text-gray-300">{r.razorpayPaymentId}</span></div>
                                </div>
                              )}
                              {r.paymentScreenshot && (
                                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                  <a
                                    href={r.paymentScreenshot}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="px-2.5 py-1 bg-yellow-500/20 border border-yellow-500/30 rounded text-yellow-300 text-xs font-mono"
                                  >
                                    View Screenshot
                                  </a>
                                  {r.paymentStatus === "pending" && (
                                    <>
                                      <button
                                        onClick={() => handlePaymentStatus(r._id, "approved")}
                                        className="px-2.5 py-1 bg-green-600 hover:bg-green-500 rounded text-xs cursor-pointer text-white font-semibold"
                                      >
                                        Approve
                                      </button>
                                      <button
                                        onClick={() => handlePaymentStatus(r._id, "rejected")}
                                        className="px-2.5 py-1 bg-red-600 hover:bg-red-500 rounded text-xs cursor-pointer text-white font-semibold"
                                      >
                                        Reject
                                      </button>
                                    </>
                                  )}
                                </div>
                              )}
                            </td>
                            <td className="py-4 px-4 whitespace-nowrap">
                              {r.referralCode ? (
                                <span className="px-2.5 py-1 rounded-lg bg-teal-500/15 border border-teal-500/35 text-teal-300 font-mono text-xs font-bold tracking-wider">
                                  {r.referralCode}
                                </span>
                              ) : (
                                <span className="text-gray-500 font-mono text-xs">N/A</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
              <div className="space-y-4">
                {filteredRegistrations.map((r, index) => (
                  <motion.div
                    key={r._id}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.4, delay: index * 0.1 }}
                    whileHover={{ scale: 1.02, x: 5 }}
                    className="bg-gradient-to-r from-[#0F1A24]/80 to-black/80 backdrop-blur-md rounded-xl p-6 border border-teal-500/30 hover:border-teal-400/50 transition-all shadow-lg relative overflow-hidden group"
                  >
                    {/* Hover Effect */}
                    <div className="absolute inset-0 bg-gradient-to-r from-teal-500/5 to-cyan-500/5 opacity-0 group-hover:opacity-100 transition-opacity"></div>

                    <div className="relative z-10 flex flex-col lg:flex-row gap-6">
                      {/* Event Info */}
                      <div className="flex-1">
                        <div className="flex items-start gap-3">
                          <div className="w-10 h-10 bg-teal-500/20 rounded-lg flex items-center justify-center flex-shrink-0">
                            <Calendar className="w-5 h-5 text-teal-400" />
                          </div>
                          <div>
                            <p className="text-teal-400 font-bold text-lg mb-2">{r.eventId?.title}</p>
                            <p className="text-gray-500 text-sm mb-2">
                              Amount: Rs. {r.amount || r.eventId?.fee || 0} | Payment: <span className={`font-semibold capitalize ${
                                r.paymentStatus === 'approved' ? 'text-green-400' : r.paymentStatus === 'pending' ? 'text-yellow-400' : r.paymentStatus === 'rejected' ? 'text-red-400' : 'text-gray-400'
                              }`}>{r.paymentStatus || "free"}</span>
                            </p>
                            {r.referralCode && (
                              <p className="text-xs font-mono text-teal-300 mb-2">
                                Volunteer Referral Code: <span className="font-bold tracking-wider">{r.referralCode}</span>
                              </p>
                            )}
                            {(r.phone || typeof r.hasLaptop === "boolean") && (
                              <div className="flex flex-wrap items-center gap-2 mb-2">
                                {r.phone && (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-mono text-[11px]">
                                    <Phone className="w-3 h-3" />
                                    +91 {r.phone}
                                  </span>
                                )}
                                {typeof r.hasLaptop === "boolean" && (
                                  <span
                                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-mono text-[11px] font-semibold border ${
                                      r.hasLaptop
                                        ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
                                        : "bg-amber-500/15 border-amber-500/30 text-amber-300"
                                    }`}
                                  >
                                    <Laptop className="w-3 h-3" />
                                    Bringing Laptop: {r.hasLaptop ? "Yes" : "No"}
                                  </span>
                                )}
                              </div>
                            )}
                            {r.razorpayPaymentId && (
                              <div className="mt-2 mb-3 flex flex-col gap-1 text-[10px] font-mono text-gray-400 bg-teal-950/15 border border-teal-500/20 rounded-lg p-2.5 max-w-xs">
                                <div>Order: <span className="text-gray-300 font-semibold">{r.razorpayOrderId}</span></div>
                                <div>Payment: <span className="text-gray-300 font-semibold">{r.razorpayPaymentId}</span></div>
                              </div>
                            )}
                            <div className="flex items-center gap-2 text-gray-400 text-sm">
                              <Calendar className="w-4 h-4" />
                              <span>
                                {new Date(r.eventId?.startDate).toLocaleDateString('en-US', {
                                  month: 'short',
                                  day: 'numeric',
                                  year: 'numeric'
                                })}
                              </span>
                              <span className="text-teal-400">→</span>
                              <span>
                                {new Date(r.eventId?.endDate).toLocaleDateString('en-US', {
                                  month: 'short',
                                  day: 'numeric',
                                  year: 'numeric'
                                })}
                              </span>
                            </div>

                            {/* WhatsApp Group Link */}
                            <div className="mt-3 flex flex-wrap items-center gap-2">
                              {r.eventId?.whatsappLink && (
                                <a
                                  href={r.eventId.whatsappLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-500/20 to-green-500/20 border border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/30 hover:text-emerald-300 font-mono text-xs font-bold transition-all shadow-[0_0_15px_rgba(16,185,129,0.15)] hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
                                >
                                  <MessageCircle className="w-3.5 h-3.5 fill-emerald-400/20" />
                                  <span>Join WhatsApp Group</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              )}

                              {user.role !== "admin" && (
                                <button
                                  onClick={() => setActiveTab("certificates")}
                                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-gradient-to-r from-teal-500/20 to-cyan-500/20 border border-teal-500/40 text-teal-300 hover:bg-teal-500/30 hover:text-white font-mono text-xs font-bold transition-all shadow-[0_0_15px_rgba(20,184,166,0.15)] hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
                                >
                                  <Award className="w-3.5 h-3.5 text-teal-400" />
                                  <span>View Certificate</span>
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Bottom Border Animation */}
                    <motion.div
                      className="absolute bottom-0 left-0 h-1 bg-gradient-to-r from-teal-400 to-cyan-400"
                      initial={{ width: 0 }}
                      whileHover={{ width: "100%" }}
                      transition={{ duration: 0.3 }}
                    />
                  </motion.div>
                ))}
              </div>
              )
            ) : (
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="bg-[#0F1A24]/80 backdrop-blur-md rounded-xl p-12 border border-teal-500/20 text-center"
              >
                <div className="w-20 h-20 bg-teal-500/10 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Calendar className="w-10 h-10 text-teal-400" />
                </div>
                <p className="text-gray-400 text-lg font-mono">
                  {user.role === "admin" 
                    ? "No registrations found for the selected filter." 
                    : "You haven't registered for any events yet."}
                </p>
                <p className="text-gray-600 text-sm mt-2">
                  {user.role !== "admin" && "Check out our upcoming events!"}
                </p>
              </motion.div>
            )}
          </motion.div>
          );
        })()}

        {/* Manage Team Section */}
        {activeTab === "team" && user.role === "admin" && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-3xl font-black text-white flex items-center gap-3">
                <Users className="w-8 h-8 text-teal-400" />
                MANAGE TEAM MEMBERS
              </h2>
              <button
                onClick={handleOpenAddModal}
                className="flex items-center gap-2 px-4 py-2 bg-teal-400 hover:bg-teal-300 text-black font-bold rounded-lg transition shadow-lg text-sm"
              >
                <UserPlus className="w-5 h-5" />
                Add Team Member
              </button>
            </div>

            {loadingTeam ? (
              <div className="bg-[#0F1A24]/80 backdrop-blur-md rounded-xl p-12 border border-teal-500/20 text-center">
                <div className="w-16 h-16 border-4 border-teal-400 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
                <p className="text-gray-400 font-mono text-sm">Loading team members...</p>
              </div>
            ) : teamMembers.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {teamMembers.map((member, index) => (
                  <motion.div
                    key={member._id}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.4, delay: index * 0.05 }}
                    className="bg-gradient-to-r from-[#0F1A24]/85 to-black/85 backdrop-blur-md rounded-xl p-5 border border-teal-500/30 hover:border-teal-400/50 transition relative overflow-hidden group flex gap-4 items-center"
                  >
                    {/* Avatar */}
                    <div className="w-20 h-20 rounded-full overflow-hidden border-2 border-teal-400/50 flex-shrink-0 bg-gray-900">
                      <img
                        src={member.profileImage}
                        alt={member.name}
                        className="w-full h-full object-cover"
                      />
                    </div>

                    {/* Details */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-white font-bold text-lg truncate">{member.name}</h3>
                        <span className="px-2 py-0.5 bg-teal-500/20 border border-teal-500/30 rounded text-teal-400 text-xs font-mono">
                          Order: {member.order}
                        </span>
                      </div>
                      <p className="text-teal-400 text-sm font-semibold truncate mb-1">{member.role}</p>
                      <p className="text-gray-400 text-xs truncate">
                        {member.branch ? `${member.branch} - ` : ""}Year {member.year || "N/A"}
                      </p>
                    </div>

                    {/* Actions */}
                    <div className="flex flex-col gap-2 flex-shrink-0">
                      <button
                        onClick={() => handleOpenEditModal(member)}
                        className="px-3 py-1.5 bg-teal-500/10 hover:bg-teal-500/20 border border-teal-500/30 text-teal-400 rounded-lg text-xs font-bold transition"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => handleDeleteMember(member._id)}
                        className="px-3 py-1.5 bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-400 rounded-lg text-xs font-bold transition"
                      >
                        Delete
                      </button>
                    </div>
                  </motion.div>
                ))}
              </div>
            ) : (
              <div className="bg-[#0F1A24]/80 backdrop-blur-md rounded-xl p-12 border border-teal-500/20 text-center">
                <div className="w-20 h-20 bg-teal-500/10 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Users className="w-10 h-10 text-teal-400" />
                </div>
                <p className="text-gray-400 text-lg font-mono">No team members registered yet.</p>
              </div>
            )}
          </motion.div>
        )}

        {/* Admin Attendance Section */}
        {activeTab === "attendance" && user.role === "admin" && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            {/* QR Scanner */}
            <div className="bg-gradient-to-br from-[#0F1A24]/90 to-black/90 backdrop-blur-md rounded-2xl p-8 mb-8 border-2 border-teal-500/30 shadow-2xl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                <h2 className="text-2xl font-bold text-teal-400 flex items-center gap-2">
                  <ScanLine className="w-6 h-6" />
                  QR Code Scanner
                </h2>
                <button
                  onClick={downloadAllQRsPDF}
                  disabled={isDownloadingPDF}
                  className="px-4 py-2 bg-teal-500/10 hover:bg-teal-500/20 border border-teal-500/30 text-teal-400 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  {isDownloadingPDF ? "Generating PDF..." : "Download All QRs PDF (Print Badges)"}
                </button>
              </div>

              {/* Attendance Type Selection */}
              <div className="flex flex-wrap gap-4 mb-6">
                <div className="flex items-center gap-2">
                  <label className="text-gray-400 text-sm font-mono">Type:</label>
                  <select
                    value={attendanceType}
                    onChange={(e) => setAttendanceType(e.target.value)}
                    className="px-3 py-2 bg-black/60 border border-teal-500/30 rounded-lg text-white text-sm focus:outline-none focus:border-teal-400"
                  >
                    <option value="meeting">Meeting</option>
                    <option value="event">Event</option>
                  </select>
                </div>

                {attendanceType === "event" && (
                  <div className="flex items-center gap-2">
                    <label className="text-gray-400 text-sm font-mono">Event:</label>
                    <select
                      value={selectedEventId}
                      onChange={(e) => setSelectedEventId(e.target.value)}
                      className="px-3 py-2 bg-black/60 border border-teal-500/30 rounded-lg text-white text-sm focus:outline-none focus:border-teal-400 max-w-xs"
                    >
                      <option value="">Select Event</option>
                      {events.map((evt) => (
                        <option key={evt._id} value={evt._id}>{evt.title}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Scanner Area */}
              <div className="flex flex-col items-center gap-4">
                <div
                  id="qr-reader"
                  ref={scannerRef}
                  className="w-full max-w-md rounded-xl overflow-hidden border-2 border-teal-500/30"
                  style={{ minHeight: scannerActive ? '300px' : '0px' }}
                ></div>

                <div className="flex gap-3">
                  {!scannerActive ? (
                    <button
                      onClick={startScanner}
                      disabled={attendanceType === "event" && !selectedEventId}
                      className="flex items-center gap-2 px-6 py-3 bg-teal-400 hover:bg-teal-300 text-black font-bold rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <ScanLine className="w-5 h-5" />
                      Start Scanner
                    </button>
                  ) : (
                    <button
                      onClick={stopScanner}
                      className="flex items-center gap-2 px-6 py-3 bg-red-500 hover:bg-red-400 text-white font-bold rounded-lg transition cursor-pointer"
                    >
                      <XCircle className="w-5 h-5" />
                      Stop Scanner
                    </button>
                  )}
                </div>

                {attendanceType === "event" && !selectedEventId && (
                  <p className="text-yellow-400 text-sm font-mono">⚠️ Please select an event before starting the scanner.</p>
                )}
              </div>

              {/* Scan Result */}
              <AnimatePresence>
                {scanResult && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className={`mt-6 p-4 rounded-xl border ${
                      scanResult.success
                        ? "bg-green-500/10 border-green-500/30"
                        : "bg-red-500/10 border-red-500/30"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      {scanResult.success ? (
                        <CheckCircle className="w-8 h-8 text-green-400 flex-shrink-0" />
                      ) : (
                        <XCircle className="w-8 h-8 text-red-400 flex-shrink-0" />
                      )}
                      <div>
                        <p className={`font-bold ${
                          scanResult.success ? "text-green-400" : "text-red-400"
                        }`}>
                          {scanResult.message}
                        </p>
                        {scanResult.user && (
                          <p className="text-gray-400 text-sm mt-1">
                            {scanResult.user.name} | {scanResult.user.rollno} | {scanResult.user.userType === "member" ? "Core Member" : "Ordinary User"}
                          </p>
                        )}
                      </div>
                    </div>
                    <button
                      onClick={() => { setScanResult(null); }}
                      className="mt-3 text-xs text-gray-500 hover:text-gray-300 font-mono cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Attendance History & Volunteer Performance Side-by-Side */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Normal Attendance Records (Unchanged) */}
              <div className="lg:col-span-6 bg-gradient-to-br from-[#0F1A24]/90 to-black/90 backdrop-blur-md rounded-2xl p-6 sm:p-8 border-2 border-teal-500/30 shadow-2xl">
              <h2 className="text-2xl font-bold text-teal-400 flex items-center gap-2 mb-6">
                <Clock className="w-6 h-6" />
                Attendance Records
              </h2>

              {/* Filters */}
              <div className="flex flex-wrap gap-4 mb-6">
                <div className="flex items-center gap-2">
                  <label className="text-gray-400 text-sm font-mono">Filter:</label>
                  <select
                    value={attendanceFilter}
                    onChange={(e) => setAttendanceFilter(e.target.value)}
                    className="px-3 py-2 bg-black/60 border border-teal-500/30 rounded-lg text-white text-sm focus:outline-none focus:border-teal-400"
                  >
                    <option value="all">All Users</option>
                    <option value="member">Core Members</option>
                    <option value="ordinary">Ordinary Users</option>
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-gray-400 text-sm font-mono">Date:</label>
                  <input
                    type="date"
                    value={attendanceDateFilter}
                    onChange={(e) => setAttendanceDateFilter(e.target.value)}
                    className="px-3 py-2 bg-black/60 border border-teal-500/30 rounded-lg text-white text-sm focus:outline-none focus:border-teal-400"
                  />
                </div>
                <div className="flex items-center gap-4 ml-auto">
                  <span className="px-3 py-1 bg-teal-500/20 border border-teal-500/30 rounded-full text-teal-400 text-xs font-mono">
                    Members: {totalMembers}
                  </span>
                  <span className="px-3 py-1 bg-cyan-500/20 border border-cyan-500/30 rounded-full text-cyan-400 text-xs font-mono">
                    Ordinary: {totalOrdinary}
                  </span>
                </div>
              </div>

              {/* Member Records */}
              {(attendanceFilter === "all" || attendanceFilter === "member") && memberRecords.length > 0 && (
                <div className="mb-6">
                  <h3 className="text-lg font-bold text-teal-400 mb-3 flex items-center gap-2">
                    <Users className="w-5 h-5" /> Core Members ({memberRecords.length})
                  </h3>
                  <div className="space-y-2">
                    {memberRecords.map((record, idx) => (
                      <motion.div
                        key={record._id}
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: idx * 0.03 }}
                        className="flex items-center gap-4 p-3 bg-black/40 rounded-lg border border-teal-500/15 hover:border-teal-500/30 transition"
                      >
                        <div className="w-9 h-9 bg-teal-500/20 rounded-full flex items-center justify-center flex-shrink-0">
                          <User className="w-4 h-4 text-teal-400" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-white font-semibold text-sm truncate">{record.userId?.name}</p>
                          <p className="text-gray-500 text-xs">{record.userId?.rollno} · {record.userId?.branch}</p>
                        </div>
                        <span className={`px-2 py-1 rounded text-xs font-mono font-bold ${
                          record.type === "meeting" 
                            ? "bg-purple-500/20 text-purple-400 border border-purple-500/30" 
                            : "bg-blue-500/20 text-blue-400 border border-blue-500/30"
                        }`}>
                          {record.type}
                        </span>
                        {record.eventId && (
                          <span className="text-gray-400 text-xs truncate max-w-[120px]">{record.eventId?.title}</span>
                        )}
                        <span className="text-gray-600 text-xs font-mono">
                          {new Date(record.markedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                        </span>
                      </motion.div>
                    ))}
                  </div>
                </div>
              )}

              {/* Ordinary Records */}
              {(attendanceFilter === "all" || attendanceFilter === "ordinary") && ordinaryRecords.length > 0 && (
                <div>
                  <h3 className="text-lg font-bold text-cyan-400 mb-3 flex items-center gap-2">
                    <User className="w-5 h-5" /> Ordinary Users ({ordinaryRecords.length})
                  </h3>
                  <div className="space-y-2">
                    {ordinaryRecords.map((record, idx) => (
                      <motion.div
                        key={record._id}
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: idx * 0.03 }}
                        className="flex items-center gap-4 p-3 bg-black/40 rounded-lg border border-cyan-500/15 hover:border-cyan-500/30 transition"
                      >
                        <div className="w-9 h-9 bg-cyan-500/20 rounded-full flex items-center justify-center flex-shrink-0">
                          <User className="w-4 h-4 text-cyan-400" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-white font-semibold text-sm truncate">{record.userId?.name}</p>
                          <p className="text-gray-500 text-xs">{record.userId?.rollno} · {record.userId?.branch}</p>
                        </div>
                        <span className="px-2 py-1 bg-blue-500/20 text-blue-400 border border-blue-500/30 rounded text-xs font-mono font-bold">event</span>
                        <span className="text-gray-400 text-xs truncate max-w-[120px]">{record.eventId?.title}</span>
                        <span className="text-gray-600 text-xs font-mono">
                          {new Date(record.markedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                        </span>
                      </motion.div>
                    ))}
                  </div>
                </div>
              )}

              {memberRecords.length === 0 && ordinaryRecords.length === 0 && (
                <div className="text-center py-12">
                  <div className="w-16 h-16 bg-teal-500/10 rounded-full flex items-center justify-center mx-auto mb-4">
                    <Clock className="w-8 h-8 text-teal-400" />
                  </div>
                  <p className="text-gray-400 font-mono">No attendance records found for this date.</p>
                </div>
              )}
              </div>

              {/* Volunteer Performance Section (Beside Normal Attendance) */}
              <div className="lg:col-span-6 bg-gradient-to-br from-[#0F1A24]/90 to-black/90 backdrop-blur-md rounded-2xl p-6 sm:p-8 border-2 border-teal-500/30 shadow-2xl">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
                  <h2 className="text-2xl font-bold text-teal-400 flex items-center gap-2">
                    <Trophy className="w-6 h-6" />
                    Volunteer Performance
                  </h2>
                  <div className="flex items-center gap-2">
                    {effectiveLeaderboardEventId && (
                      <>
                        {leaderboardData.referralEnabled && (
                          <button
                            type="button"
                            onClick={() => setShowManageVolunteersModal(true)}
                            className="px-3 py-1.5 bg-teal-500/10 hover:bg-teal-500/20 border border-teal-500/30 text-teal-300 rounded-lg text-xs font-mono font-bold transition flex items-center gap-1.5 cursor-pointer"
                          >
                            <Settings className="w-3.5 h-3.5" />
                            Manage Volunteers
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => fetchEventLeaderboard(effectiveLeaderboardEventId)}
                          className="p-2 bg-black/50 hover:bg-teal-500/15 border border-teal-500/30 text-teal-400 rounded-lg transition cursor-pointer"
                          title="Refresh Leaderboard"
                        >
                          <RefreshCw className={`w-4 h-4 ${loadingLeaderboard ? "animate-spin" : ""}`} />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Event Selection synced with Attendance Event */}
                <div className="flex flex-wrap items-center gap-3 mb-6">
                  <label className="text-gray-400 text-sm font-mono">Event:</label>
                  <select
                    value={effectiveLeaderboardEventId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setLeaderboardEventId(nextId);
                      if (attendanceType === "event") {
                        setSelectedEventId(nextId);
                      }
                    }}
                    className="flex-1 min-w-[180px] px-3 py-2 bg-black/60 border border-teal-500/30 rounded-lg text-white text-sm focus:outline-none focus:border-teal-400"
                  >
                    <option value="">Select Event</option>
                    {events.map((evt) => (
                      <option key={evt._id} value={evt._id}>
                        {evt.title}
                      </option>
                    ))}
                  </select>
                </div>

                {!effectiveLeaderboardEventId ? (
                  <div className="text-center py-12">
                    <div className="w-16 h-16 bg-teal-500/10 rounded-full flex items-center justify-center mx-auto mb-4">
                      <Trophy className="w-8 h-8 text-teal-400" />
                    </div>
                    <p className="text-gray-400 font-mono text-sm">
                      Select an event to view volunteer referral performance.
                    </p>
                  </div>
                ) : loadingLeaderboard ? (
                  <div className="text-center py-12">
                    <div className="w-10 h-10 border-4 border-teal-400 border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
                    <p className="text-gray-400 font-mono text-sm">Loading volunteer leaderboard...</p>
                  </div>
                ) : !leaderboardData.referralEnabled ? (
                  <div className="text-center py-12">
                    <div className="w-16 h-16 bg-gray-800/60 rounded-full flex items-center justify-center mx-auto mb-4">
                      <Trophy className="w-8 h-8 text-gray-500" />
                    </div>
                    <p className="text-gray-400 font-mono text-sm">
                      Volunteer Referral System is disabled for this event.
                    </p>
                  </div>
                ) : leaderboardData.leaderboard.length === 0 ? (
                  <div className="text-center py-12">
                    <div className="w-16 h-16 bg-teal-500/10 rounded-full flex items-center justify-center mx-auto mb-4">
                      <Users className="w-8 h-8 text-teal-400" />
                    </div>
                    <p className="text-gray-400 font-mono text-sm">
                      No volunteers assigned to this event yet.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-teal-500/20">
                    <table className="w-full text-left border-collapse text-xs sm:text-sm">
                      <thead>
                        <tr className="bg-black/60 border-b border-teal-500/20 text-[11px] font-mono uppercase text-gray-400">
                          <th className="py-3 px-3">Rank</th>
                          <th className="py-3 px-3">Volunteer Name</th>
                          <th className="py-3 px-3">Volunteer ID</th>
                          <th className="py-3 px-3">Referral Code</th>
                          <th className="py-3 px-3 text-right">Total Students Referred</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-teal-500/10 bg-black/30">
                        {leaderboardData.leaderboard.map((entry) => (
                          <tr key={entry.assignmentId || entry.volunteerId} className="hover:bg-teal-500/[0.04] transition">
                            <td className="py-3 px-3 font-mono font-bold">
                              <span
                                className={`inline-flex items-center justify-center px-2 py-0.5 rounded-full text-xs ${
                                  entry.rank === 1
                                    ? "bg-yellow-500/20 text-yellow-300 border border-yellow-500/40"
                                    : entry.rank === 2
                                    ? "bg-gray-400/20 text-gray-200 border border-gray-400/40"
                                    : entry.rank === 3
                                    ? "bg-amber-600/20 text-amber-300 border border-amber-600/40"
                                    : "bg-teal-500/10 text-teal-300 border border-teal-500/20"
                                }`}
                              >
                                #{entry.rank}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-white font-semibold">
                              {entry.volunteerName}
                            </td>
                            <td className="py-3 px-3 text-gray-400 font-mono text-xs">
                              {entry.volunteerRollNo || entry.volunteerId}
                            </td>
                            <td className="py-3 px-3">
                              <span className="px-2 py-0.5 rounded bg-teal-500/15 border border-teal-500/35 text-teal-300 font-mono text-xs font-bold tracking-wider">
                                {entry.referralCode}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-right font-mono font-extrabold text-teal-300">
                              {entry.totalReferred}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}

        {/* Manage Positions Section (Admin only) */}
        {activeTab === "positions" && user.role === "admin" && (
          <ManagePositions />
        )}

        {/* Manage Certificates Section (Admin only) */}
        {activeTab === "certificates" && user.role === "admin" && (
          <ManageCertificates />
        )}

        {/* My Certificates Section (Non-admin students) */}
        {activeTab === "certificates" && user.role !== "admin" && (
          <MyCertificates />
        )}

        {/* User Attendance History (non-admin) */}
        {user.role !== "admin" && activeTab === "registrations" && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.6 }}
            className="bg-gradient-to-br from-[#0F1A24]/90 to-black/90 backdrop-blur-md rounded-2xl p-8 mt-8 border-2 border-teal-500/30 shadow-2xl"
          >
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-bold text-teal-400 flex items-center gap-2">
                <Clock className="w-6 h-6" />
                My Attendance ({myTotal})
              </h2>
              {myUserType && (
                <span className="px-3 py-1 bg-teal-500/20 border border-teal-500/30 rounded-full text-teal-400 text-xs font-mono font-bold">
                  {myUserType === "member" ? "🌟 Core Member" : "👤 Ordinary"}
                </span>
              )}
            </div>

            {myRecords.length > 0 ? (
              <div className="space-y-2">
                {myRecords.map((record, idx) => (
                  <motion.div
                    key={record._id}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: idx * 0.05 }}
                    className="flex items-center gap-4 p-3 bg-black/40 rounded-lg border border-teal-500/15 hover:border-teal-500/30 transition"
                  >
                    <div className="w-9 h-9 bg-teal-500/20 rounded-full flex items-center justify-center flex-shrink-0">
                      <CheckCircle className="w-4 h-4 text-teal-400" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-white font-semibold text-sm">{record.date}</p>
                      {record.eventId && (
                        <p className="text-gray-500 text-xs">Event: {record.eventId?.title}</p>
                      )}
                    </div>
                    {record.type && (
                      <span className={`px-2 py-1 rounded text-xs font-mono font-bold ${
                        record.type === "meeting" 
                          ? "bg-purple-500/20 text-purple-400 border border-purple-500/30" 
                          : "bg-blue-500/20 text-blue-400 border border-blue-500/30"
                      }`}>
                        {record.type}
                      </span>
                    )}
                    <span className="text-gray-600 text-xs font-mono">
                      {new Date(record.markedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </motion.div>
                ))}
              </div>
            ) : (
              <div className="text-center py-8">
                <p className="text-gray-500 font-mono text-sm">No attendance records yet.</p>
              </div>
            )}
          </motion.div>
        )}

      {/* Add / Edit Team Member Modal */}
      {showAddEditModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-[#0F1A24] border border-gray-700 rounded-2xl p-6 w-full max-w-lg shadow-2xl relative max-h-[90vh] overflow-y-auto"
          >
            <h3 className="text-2xl font-bold text-teal-400 mb-6">
              {editingMember ? "Edit Team Member" : "Add Team Member"}
            </h3>

            <form onSubmit={handleSaveMember} className="space-y-4">
              {/* Profile Image Field */}
              <div className="flex flex-col items-center gap-2 mb-4">
                {modalImagePreview ? (
                  <img
                    src={modalImagePreview}
                    alt="Preview"
                    className="w-24 h-24 rounded-full object-cover border-2 border-teal-400"
                  />
                ) : (
                  <div className="w-24 h-24 rounded-full bg-teal-400/10 border-2 border-dashed border-teal-400/40 flex items-center justify-center">
                    <Users className="w-8 h-8 text-teal-400" />
                  </div>
                )}
                <label className="text-xs bg-teal-500/20 hover:bg-teal-500/30 text-teal-400 border border-teal-500/30 px-3 py-1.5 rounded cursor-pointer transition font-mono">
                  Select Photo
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageChange}
                    className="hidden"
                  />
                </label>
              </div>

              {/* Name */}
              <div>
                <label className="block text-xs font-mono text-gray-400 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. John Doe"
                  value={modalForm.name}
                  onChange={(e) => setModalForm({ ...modalForm, name: e.target.value })}
                  className="w-full p-2.5 rounded bg-black/40 border border-gray-700 text-white focus:outline-none focus:border-teal-400 text-sm"
                />
              </div>

              {/* Role */}
              <div>
                <label className="block text-xs font-mono text-gray-400 mb-1">Role / Designation (Displayed below the name)</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Technical Lead"
                  value={modalForm.role}
                  onChange={(e) => setModalForm({ ...modalForm, role: e.target.value })}
                  className="w-full p-2.5 rounded bg-black/40 border border-gray-700 text-white focus:outline-none focus:border-teal-400 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                {/* Branch */}
                <div>
                  <label className="block text-xs font-mono text-gray-400 mb-1">Branch</label>
                  <input
                    type="text"
                    placeholder="e.g. CSE"
                    value={modalForm.branch}
                    onChange={(e) => setModalForm({ ...modalForm, branch: e.target.value })}
                    className="w-full p-2.5 rounded bg-black/40 border border-gray-700 text-white focus:outline-none focus:border-teal-400 text-sm"
                  />
                </div>

                {/* Year */}
                <div>
                  <label className="block text-xs font-mono text-gray-400 mb-1">Year / Batch</label>
                  <input
                    type="text"
                    list="team-modal-year-options"
                    placeholder="e.g. 4, 3, 2, 1, or 2026"
                    value={modalForm.year}
                    onChange={(e) => setModalForm({ ...modalForm, year: e.target.value })}
                    className="w-full p-2.5 rounded bg-black/40 border border-gray-700 text-white focus:outline-none focus:border-teal-400 text-sm"
                  />
                  <datalist id="team-modal-year-options">
                    <option value="4">Final Year (4th Year)</option>
                    <option value="3">Pre-Final Year (3rd Year)</option>
                    <option value="2">Second Year (2nd Year)</option>
                    <option value="1">First Year (1st Year)</option>
                    <option value="2026">Alumni / 2026 Passout</option>
                  </datalist>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                {/* LinkedIn URL */}
                <div>
                  <label className="block text-xs font-mono text-gray-400 mb-1">LinkedIn Profile URL</label>
                  <input
                    type="url"
                    placeholder="e.g. https://linkedin.com/in/..."
                    value={modalForm.linkedinUrl}
                    onChange={(e) => setModalForm({ ...modalForm, linkedinUrl: e.target.value })}
                    className="w-full p-2.5 rounded bg-black/40 border border-gray-700 text-white focus:outline-none focus:border-teal-400 text-sm"
                  />
                </div>

                {/* Order */}
                <div>
                  <label className="block text-xs font-mono text-gray-400 mb-1">Position Order (0 = top-most)</label>
                  <input
                    type="number"
                    required
                    placeholder="e.g. 0"
                    value={modalForm.order}
                    onChange={(e) => setModalForm({ ...modalForm, order: e.target.value })}
                    className="w-full p-2.5 rounded bg-black/40 border border-gray-700 text-white focus:outline-none focus:border-teal-400 text-sm"
                  />
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex justify-end gap-3 pt-4 border-t border-gray-750">
                <button
                  type="button"
                  onClick={() => setShowAddEditModal(false)}
                  className="px-4 py-2 border border-gray-600 hover:border-gray-500 rounded text-gray-300 font-bold transition text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-4 py-2 bg-teal-400 hover:bg-teal-300 text-black font-bold rounded transition disabled:opacity-60 disabled:cursor-not-allowed text-sm flex items-center gap-2"
                >
                  {isSaving ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* Manage Event Volunteers Modal (Admin post-creation management) */}
      {showManageVolunteersModal && effectiveLeaderboardEventId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-[#0F1A24] border border-teal-500/30 rounded-2xl p-6 w-full max-w-2xl shadow-2xl relative max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-bold text-teal-400">Manage Event Volunteers</h3>
              <button
                type="button"
                onClick={() => setShowManageVolunteersModal(false)}
                className="px-3 py-1 rounded bg-gray-800 hover:bg-gray-700 text-gray-300 text-xs font-mono cursor-pointer"
              >
                Close
              </button>
            </div>
            <EventVolunteerManager
              eventId={effectiveLeaderboardEventId}
              volunteers={modalVolunteers}
              setVolunteers={setModalVolunteers}
              immediate={true}
              onVolunteersChanged={() => fetchEventLeaderboard(effectiveLeaderboardEventId)}
            />
          </motion.div>
        </div>
      )}

      {/* Edit Profile Modal */}
      {showEditProfileModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-[#0F1A24] border border-gray-700 rounded-2xl p-6 w-full max-w-lg shadow-2xl relative max-h-[90vh] overflow-y-auto"
          >
            <h3 className="text-2xl font-bold text-teal-400 mb-6">
              Edit Profile
            </h3>

            <form onSubmit={handleSaveProfile} className="space-y-4">
              {/* Profile Image Field (Only for Team Members) */}
              {teamMemberData && (
                <div className="flex flex-col items-center gap-2 mb-4">
                  {profileImagePreview ? (
                    <img
                      src={profileImagePreview}
                      alt="Preview"
                      className="w-24 h-24 rounded-full object-cover border-2 border-teal-400"
                    />
                  ) : (
                    <div className="w-24 h-24 rounded-full bg-teal-400/10 border-2 border-dashed border-teal-400/40 flex items-center justify-center">
                      <User className="w-8 h-8 text-teal-400" />
                    </div>
                  )}
                  <label className="text-xs bg-teal-500/20 hover:bg-teal-500/30 text-teal-400 border border-teal-500/30 px-3 py-1.5 rounded cursor-pointer transition font-mono">
                    Select New Photo
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleProfileImageChange}
                      className="hidden"
                    />
                  </label>
                </div>
              )}

              {/* Name */}
              <div>
                <label className="block text-xs font-mono text-gray-400 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={profileForm.name}
                  onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                  className="w-full p-2.5 rounded bg-black/40 border border-gray-700 text-white focus:outline-none focus:border-teal-400 text-sm"
                />
              </div>

              {/* Email */}
              <div>
                <label className="block text-xs font-mono text-gray-400 mb-1">Email Address</label>
                <input
                  type="email"
                  required
                  value={profileForm.email}
                  onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                  className="w-full p-2.5 rounded bg-black/40 border border-gray-700 text-white focus:outline-none focus:border-teal-400 text-sm"
                />
              </div>

              {/* Mobile Number */}
              <div>
                <label className="block text-xs font-mono text-gray-400 mb-1">Mobile Number (10 digits)</label>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-2.5 rounded bg-black/40 border border-gray-700 text-gray-400 text-sm font-mono shrink-0">
                    +91
                  </span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    placeholder="9876543210"
                    value={profileForm.phone}
                    onChange={(e) =>
                      setProfileForm({
                        ...profileForm,
                        phone: e.target.value.replace(/\D/g, "").slice(0, 10),
                      })
                    }
                    className="w-full p-2.5 rounded bg-black/40 border border-gray-700 text-white focus:outline-none focus:border-teal-400 text-sm font-mono"
                  />
                </div>
              </div>

              {/* Roll Number */}
              <div>
                <label className="block text-xs font-mono text-gray-400 mb-1">Roll Number</label>
                <input
                  type="text"
                  required
                  value={profileForm.rollno}
                  onChange={(e) => setProfileForm({ ...profileForm, rollno: e.target.value })}
                  className="w-full p-2.5 rounded bg-black/40 border border-gray-700 text-white focus:outline-none focus:border-teal-400 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                {/* Branch */}
                <div>
                  <label className="block text-xs font-mono text-gray-400 mb-1">Branch</label>
                  <input
                    type="text"
                    required
                    value={profileForm.branch}
                    onChange={(e) => setProfileForm({ ...profileForm, branch: e.target.value })}
                    className="w-full p-2.5 rounded bg-black/40 border border-gray-700 text-white focus:outline-none focus:border-teal-400 text-sm"
                  />
                </div>

                {/* Year */}
                <div>
                  <label className="block text-xs font-mono text-gray-400 mb-1">Year / Batch</label>
                  <input
                    type="text"
                    required
                    list="profile-modal-year-options"
                    placeholder="e.g. 1-4 or 2026"
                    value={profileForm.year}
                    onChange={(e) => setProfileForm({ ...profileForm, year: e.target.value })}
                    className="w-full p-2.5 rounded bg-black/40 border border-gray-700 text-white focus:outline-none focus:border-teal-400 text-sm"
                  />
                  <datalist id="profile-modal-year-options">
                    <option value="1">1st Year</option>
                    <option value="2">2nd Year</option>
                    <option value="3">3rd Year</option>
                    <option value="4">Final Year (4th Year)</option>
                    <option value="2026">Alumni / 2026 Passout</option>
                  </datalist>
                </div>
              </div>

              {/* LinkedIn URL (Only for Team Members) */}
              {teamMemberData && (
                <div>
                  <label className="block text-xs font-mono text-gray-400 mb-1">LinkedIn Profile URL</label>
                  <input
                    type="url"
                    placeholder="https://linkedin.com/in/..."
                    value={profileForm.linkedinUrl}
                    onChange={(e) => setProfileForm({ ...profileForm, linkedinUrl: e.target.value })}
                    className="w-full p-2.5 rounded bg-black/40 border border-gray-700 text-white focus:outline-none focus:border-teal-400 text-sm"
                  />
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex justify-end gap-3 pt-4 border-t border-gray-750">
                <button
                  type="button"
                  onClick={() => setShowEditProfileModal(false)}
                  className="px-4 py-2 border border-gray-600 hover:border-gray-500 rounded text-gray-300 font-bold transition text-sm cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingProfile}
                  className="px-4 py-2 bg-teal-400 hover:bg-teal-300 text-black font-bold rounded transition disabled:opacity-60 disabled:cursor-not-allowed text-sm flex items-center gap-2 cursor-pointer"
                >
                  {isSavingProfile ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
      </div>
    </div>
  );
}
