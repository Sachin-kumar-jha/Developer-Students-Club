import { Routes, Route, useNavigate } from "react-router-dom";
import { lazy, Suspense } from "react";
import { useState, useEffect } from "react";
import Navbar from "./components/Navbar";
import CyberCampusCanvas from "./components/3d/CyberCampusCanvas.jsx";
import Hero from "./components/Hero";
import About from "./components/About";
import Events from "./components/Events";
import Team from "./components/Team";
import Gallery from "./components/Gallery";
import Contact from "./components/Contact";
import Footer from "./components/Footer";
import AboutPage from "./pages/AboutPage";
import TeamPage from "./pages/TeamPage";
import TeamSignupPage from "./pages/TeamSignupPage";
import PositionsPage from "./pages/PositionsPage";
import AddEventPage from "./components/Event/AddEvent";
import EventMediaUpload from "./components/Event/EventMediaUpload";
import { SuspenseLoader } from "./components/Skeleton/SuspenseLoader";
import { ToastContainer } from "react-toastify";
import AuthModal from "./components/AuthModal.jsx";
import PhoneCaptureModal from "./components/PhoneCaptureModal.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import Preloader from "./components/Preloader.jsx";
import { AnimatePresence, motion } from "framer-motion";
import "react-toastify/dist/ReactToastify.css";

// Lazy load pages
const ProfilePage = lazy(() => import("./pages/ProfilePage.jsx"));
const EventPage = lazy(() => import("./pages/EventPage.jsx"));
const GalleryPage = lazy(() => import("./pages/GalleryPage.jsx"));
const EventHighlightsPage = lazy(() => import("./components/Gallery/EventHighlightsPage"));
const CertificateVerificationPage = lazy(() => import("./pages/CertificateVerificationPage.jsx"));

export default function App() {
  const navigate = useNavigate();
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [isPreloading, setIsPreloading] = useState(true);

  useEffect(() => {
    if (isPreloading) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "unset";
    }
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [isPreloading]);

  return (
    <>
      <AnimatePresence mode="wait">
        {isPreloading && (
          <Preloader onComplete={() => setIsPreloading(false)} />
        )}
      </AnimatePresence>

      {showAuthModal && <AuthModal onClose={() => { setShowAuthModal(false); navigate("/") }} />}
      <PhoneCaptureModal isPreloading={isPreloading} />

      <motion.div
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{
          opacity: isPreloading ? 0 : 1,
          scale: isPreloading ? 0.98 : 1
        }}
        transition={{ duration: 0.6, ease: "easeOut" }}
        className="bg-[#060C13]/35 text-white w-full min-h-screen select-none relative"
      >
        <CyberCampusCanvas />
        <div className="relative z-10">
        <Navbar />
        <div className="md:px-5">
          <Routes>
            {/* Home Page (always accessible) */}
            <Route
              path="/"
              element={
                <>
                  <Hero />
                  <About />
                  <Events />
                  <Team />
                  <Gallery />
                  <Contact />
                </>
              }
            />

            {/* Profile Page */}
            <Route
              path="/profile/:userId"
              element={
                <Suspense fallback={<SuspenseLoader />}>
                  <ProtectedRoute onAuthRequired={() => setShowAuthModal(true)}>
                    <ProfilePage />
                  </ProtectedRoute>
                </Suspense>
              }
            />

            {/* About Page */}
            <Route
              path="/about"
              element={
                <AboutPage />
              }
            />

            {/* Events Page */}
            <Route
              path="/events"
              element={
                <Suspense fallback={<SuspenseLoader />}>
                  <EventPage />
                </Suspense>
              }
            />

            <Route
              path="/events/add"
              element={
                <ProtectedRoute onAuthRequired={() => setShowAuthModal(true)}>
                  <AddEventPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/events/edit/:id"
              element={
                <ProtectedRoute onAuthRequired={() => setShowAuthModal(true)}>
                  <AddEventPage />
                </ProtectedRoute>
              }
            />

            {/* Media upload (admin only) */}
            <Route
              path="/events/media-upload/:eventId"
              element={
                <ProtectedRoute onAuthRequired={() => setShowAuthModal(true)}>
                  <EventMediaUpload />
                </ProtectedRoute>
              }
            />

            {/* Team Page */}
            <Route
              path="/team"
              element={
                <TeamPage />
              }
            />
            <Route
              path="/team-signup"
              element={
                <TeamSignupPage />
              }
            />
            <Route
              path="/positions"
              element={
                <PositionsPage />
              }
            />

            {/* Gallery Pages */}
            <Route
              path="/gallery"
              element={
                <Suspense fallback={<SuspenseLoader />}>

                  <GalleryPage />

                </Suspense>
              }
            />
            <Route
              path="/gallery/highlights/:eventId"
              element={
                <Suspense fallback={<SuspenseLoader />}>
                  <EventHighlightsPage />
                </Suspense>
              }
            />

            {/* Contact Page */}
            <Route
              path="/contact"
              element={
                <Contact />
              }
            />

            {/* Public Certificate Verification Routes */}
            <Route
              path="/verify/:certificateId"
              element={
                <Suspense fallback={<SuspenseLoader />}>
                  <CertificateVerificationPage />
                </Suspense>
              }
            />
            <Route
              path="/verify"
              element={
                <Suspense fallback={<SuspenseLoader />}>
                  <CertificateVerificationPage />
                </Suspense>
              }
            />
            <Route
              path="/verify-certificate/:certificateId"
              element={
                <Suspense fallback={<SuspenseLoader />}>
                  <CertificateVerificationPage />
                </Suspense>
              }
            />
          </Routes>
        </div>

        <ToastContainer
          position="top-center"
          autoClose={3000}
          hideProgressBar={false}
          newestOnTop={true}
          closeOnClick
          rtl={false}
          pauseOnFocusLoss
          draggable
          pauseOnHover
        />
        <Footer />
        </div>
      </motion.div>
    </>
  );
}
