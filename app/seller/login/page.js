"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { sendOTP } from "../../services/api";
import { useRouter } from "next/navigation";
import CryptoJS from "crypto-js";
import { useSession, signIn, getSession } from "next-auth/react";
import Logo from '../../components/brand/Logo';
import { safeBackPath } from '../../utils/sessionExpiry';
import { SELLER_TERMS_URL, PRIVACY_URL } from '../../utils/shopLinks';

// A policy page on the shop's site, in a new tab; plain text when the shop URL isn't configured.
function PolicyLink({ href, children }) {
  if (!href) return <span className="font-medium text-gray-700">{children}</span>;
  return <a href={href} target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline underline-offset-2 hover:opacity-80">{children}</a>;
}

export default function Home() {
  const router = useRouter();
  const [phoneNumber, setPhoneNumber] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState("");
  const [whatsappUpdates, setWhatsappUpdates] = useState(false);
  // Where to go after signing in (e.g. back from an expired login, or Oyklane's connect page).
  const [back, setBack] = useState(null);
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setBack(safeBackPath(params.get('callbackUrl')));
    setExpired(params.get('expired') === '1');
  }, []);

  // Validate phone number (10-15 digits)
  const isValidPhone = (phone) => {
    return /^\d{10,15}$/.test(phone);
  };

  // Handle send OTP
  const handleSendOTP = async () => {
    if (!isValidPhone(phoneNumber)) {
      setError("Please enter a valid 10-15 digit phone number");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const data = await sendOTP(phoneNumber);

      if (data.success) {
        setOtpSent(true);
        setError(""); // Clear any previous errors
      } else {
        setError(data.message || "Failed to send OTP. Please try again.");
        setOtpSent(false);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Something went wrong. Please try again.");
      setOtpSent(false);
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // Handle OTP verification — goes through NextAuth's credentials provider
  // (auth: 'seller', see app/api/auth/[...nextauth]/route.js) so a real
  // session gets established. This previously called the raw verifyOTP()
  // API helper directly and checked a `data.status` field that the API
  // response never actually has (it returns `success`, not `status`) — the
  // Continue button could never succeed, and even if that check had been
  // fixed, no NextAuth session would exist afterward since signIn() was
  // never called at all. Both are fixed here in one pass.
  const handleContinue = async () => {
    if (!otp || otp.trim().length === 0) {
      setError("Please enter the OTP");
      return;
    }

    setVerifying(true);
    setError("");

    try {
      const result = await signIn("credentials", {
        phone: phoneNumber,
        otp,
        auth: "seller",
        redirect: false,
      });

      if (result?.ok) {
        sessionStorage.setItem('verified_phone', phoneNumber);
        const session = await getSession();
        if (session?.user?.isNewUser) {
          router.push(back ? `/onboarding?next=${encodeURIComponent(back)}` : `/onboarding`);
        } else {
          router.push(back || `/store-manage`);
        }
      } else {
        setError("Invalid OTP. Please try again.");
      }
    } catch (err) {
      setError("Failed to verify OTP. Please try again.");
      console.error(err);
    } finally {
      setVerifying(false);
    }
  };

  // Handle resend OTP
  const handleResendOTP = async () => {
    setOtp("");
    setOtpSent(false);
    await handleSendOTP();
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-white">
      {/* Left Section - Login Form */}
      <div className="w-full md:w-1/2 flex flex-col justify-center items-center p-6 md:p-12">
        <div className="w-full max-w-md">
          <div className="mb-8">
            <h1 className="sr-only">Oykloom Seller</h1>
            <Logo className="h-11 w-auto" label="Seller" />
          </div>
          
          <div className="mb-8">
            <h2 className="text-2xl font-semibold text-black">Welcome to Oykloom</h2>
            <p className="text-gray-600 mt-1">Create your account to start selling</p>
            {expired && (
              <p className="mt-3 rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                You were signed out. Please sign in again.
              </p>
            )}
          </div>

          <div className="space-y-4">
            <div>
              <div className="relative">
                <input 
                  type="text" 
                  placeholder="Enter Mobile Number" 
                  className="w-full p-2 border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-primary focus:border-transparent"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  disabled={otpSent || loading}
                />
                <button 
                  className={`absolute right-0 top-0 h-full px-3 ${
                    loading ? 'bg-gray-400' : isValidPhone(phoneNumber) ? 'bg-primary hover:bg-primary-dark' : 'bg-gray-400'
                  } text-white rounded-r-md font-medium transition-colors text-sm`}
                  onClick={handleSendOTP}
                  disabled={!isValidPhone(phoneNumber) || loading || otpSent}
                >
                  {loading ? 'Sending...' : otpSent ? 'Sent' : 'Send OTP'}
                </button>
              </div>
              {error && <p className="text-red-500 text-sm mt-1">{error}</p>}
              {!error && !isValidPhone(phoneNumber) && phoneNumber.length > 0 && (
                <p className="text-red-500 text-sm mt-1">Please enter a valid phone number (10-15 digits)</p>
              )}
            </div>

            <div>
              <div className="relative">
                <input 
                  type="text" 
                  placeholder="Enter OTP" 
                  className={`w-full p-2 border ${error && !otpSent ? 'border-red-500' : 'border-gray-300'} rounded-md focus:outline-none focus:ring-1 focus:ring-primary focus:border-transparent ${!otpSent ? 'opacity-50 cursor-not-allowed' : ''}`}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  disabled={!otpSent || loading}
                />
                {otpSent && (
                  <button 
                    className="text-primary text-xs font-medium absolute right-3 top-1/2 transform -translate-y-1/2"
                    onClick={handleResendOTP}
                    disabled={loading || verifying}
                  >
                    Resend
                  </button>
                )}
              </div>
              {error && !otpSent && (
                <p className="text-red-500 text-sm mt-1">{error}</p>
              )}
            </div>

            <div className="flex items-center">
              <input 
                type="checkbox" 
                id="whatsapp-updates" 
                className="h-3.5 w-3.5 text-primary focus:ring-primary border-gray-300 rounded"
                checked={whatsappUpdates}
                onChange={(e) => setWhatsappUpdates(e.target.checked)}
              />
              <label htmlFor="whatsapp-updates" className="ml-2 block text-xs text-gray-700">
                I want to receive important updates on WhatsApp
              </label>
            </div>

            <button 
              className={`w-full p-2 ${
                otpSent && otp.length > 0 ? 'bg-primary hover:bg-primary-dark' : 'bg-gray-400'
              } text-white rounded-md font-medium transition-colors text-sm`}
              onClick={handleContinue}
              disabled={!otpSent || otp.length === 0 || verifying}
            >
              {verifying ? 'Verifying...' : 'Continue'}
            </button>

            <p className="text-xs text-center text-gray-600">
              By clicking you agree to our{" "}
              <PolicyLink href={SELLER_TERMS_URL}>Seller terms</PolicyLink>
              {" "}and{" "}
              <PolicyLink href={PRIVACY_URL}>Privacy policy</PolicyLink>
            </p>
          </div>
        </div>
      </div>

      {/* Right Section - Info Graphics */}
      <div className="w-full md:w-1/2 bg-gray-50 p-6 md:p-12 flex flex-col justify-center">
        <div className="max-w-lg mx-auto">
          <h2 className="text-lg md:text-xl font-semibold text-black mb-6">
            Grow your business faster by selling on Oykloom
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="flex items-start space-x-3">
              <div className="w-8 h-8 rounded-full bg-primary-light flex items-center justify-center flex-shrink-0">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
              </div>
              <div>
                <h3 className="font-semibold text-sm text-black">11 lakh+</h3>
                <p className="text-xs text-gray-600">Suppliers are selling commission-free</p>
              </div>
            </div>

            <div className="flex items-start space-x-3">
              <div className="w-8 h-8 rounded-full bg-primary-light flex items-center justify-center flex-shrink-0">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              </div>
              <div>
                <h3 className="font-semibold text-sm text-black">19000+</h3>
                <p className="text-xs text-gray-600">Pincodes supported for delivery</p>
              </div>
            </div>

            <div className="flex items-start space-x-3">
              <div className="w-8 h-8 rounded-full bg-primary-light flex items-center justify-center flex-shrink-0">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <div>
                <h3 className="font-semibold text-sm text-black">Crore of</h3>
                <p className="text-xs text-gray-600">Customers buy across India</p>
              </div>
            </div>

            <div className="flex items-start space-x-3">
              <div className="w-8 h-8 rounded-full bg-primary-light flex items-center justify-center flex-shrink-0">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M3 14h18m-9-4v8m-7 0h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                </svg>
              </div>
              <div>
                <h3 className="font-semibold text-sm text-black">700+</h3>
                <p className="text-xs text-gray-600">Categories to sell</p>
              </div>
            </div>
          </div>

          <div className="mt-12">
            <h3 className="text-base font-semibold text-black mb-3">All you need to sell on Oykloom is:</h3>
            
            <div className="space-y-4">
              <div className="flex items-center">
                <div className="w-5 h-5 rounded-full bg-primary-light flex items-center justify-center mr-2">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                <span className="text-gray-700">Tax Details</span>
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 ml-1 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>

              <div>
                <div className="flex items-center ml-9">
                  <span className="w-1 h-1 rounded-full bg-gray-700 mr-2"></span>
                  <span className="text-gray-700">Enrolment ID/UIN</span>
                  <span className="ml-2 text-xs bg-gray-200 text-gray-700 px-2 py-0.5 rounded">For Non-GST sellers</span>
                  <span className="ml-1 text-xs bg-primary text-white px-2 py-0.5 rounded">New</span>
                </div>
              </div>

              <div>
                <div className="flex items-center ml-9">
                  <span className="w-1 h-1 rounded-full bg-gray-700 mr-2"></span>
                  <span className="text-gray-700">GSTIN</span>
                  <span className="ml-2 text-xs text-gray-500">Regular & Composition GST sellers</span>
                </div>
              </div>

              <div className="flex items-center">
                <div className="w-5 h-5 rounded-full bg-primary-light flex items-center justify-center mr-2">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                <span className="text-gray-700">Bank Account</span>
              </div>
            </div>
          </div>

          <div className="mt-8 flex justify-center">
            <Image
              src="/store.svg"
              alt="A local store with parcels ready for same-day delivery"
              width={240}
              height={180}
              className="object-contain"
              priority
            />
          </div>
        </div>
      </div>
    </div>
  );
}
