"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export default function ThankYouPage() {
  const router = useRouter();
  const [countdown, setCountdown] = useState(3);
  const [after, setAfter] = useState('/store-manage');
  
  useEffect(() => {
    // Check if user arrived here legitimately
    const authData = localStorage.getItem('sellerAuth');
    if (!authData) {
      router.push('/onboarding');
      return;
    }
    
    // Auto-redirect after 3 seconds: back to a connect page if onboarding started there, else the dashboard.
    const next = sessionStorage.getItem('afterOnboarding') || '/store-manage';
    setAfter(next);
    const timer = setTimeout(() => {
      sessionStorage.removeItem('afterOnboarding');
      router.push(next);
    }, 3000);
    
    // Countdown timer
    const interval = setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
    };
  }, [router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-white p-6">
      <div className="max-w-md w-full bg-white rounded-lg shadow-sm border border-gray-200 p-8 text-center">
        <div className="flex justify-center mb-4">
          <div className="w-16 h-16 bg-primary-light rounded-full flex items-center justify-center">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-10 w-10 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
        </div>
        
        <h1 className="text-2xl font-bold text-gray-800 mb-2">Onboarding Complete!</h1>
        <p className="text-sm text-gray-600 mb-2">Thank you for joining Oykloom. Your seller account is now being set up.</p>
        <p className="text-xs text-purple-600 font-medium mb-6">Redirecting to dashboard in {countdown} seconds...</p>
        
        <div className="bg-primary-light rounded-lg p-4 mb-6">
          <h2 className="text-sm font-medium text-gray-800 mb-2">What happens next?</h2>
          <ul className="text-xs text-gray-600 space-y-2 text-left">
            <li className="flex items-start">
              <span className="w-4 h-4 bg-primary rounded-full text-white flex items-center justify-center text-xs mr-2 flex-shrink-0 mt-0.5">1</span>
              <span>Our team will verify your account details within 24-48 hours</span>
            </li>
            <li className="flex items-start">
              <span className="w-4 h-4 bg-primary rounded-full text-white flex items-center justify-center text-xs mr-2 flex-shrink-0 mt-0.5">2</span>
              <span>You&apos;ll receive an email confirmation once your account is activated</span>
            </li>
            <li className="flex items-start">
              <span className="w-4 h-4 bg-primary rounded-full text-white flex items-center justify-center text-xs mr-2 flex-shrink-0 mt-0.5">3</span>
              <span>Log in to your seller dashboard to list your first product</span>
            </li>
          </ul>
        </div>
        
        <div className="flex justify-center mb-6">
          <Image 
            src="/onboarding-complete.png" 
            alt="Onboarding complete" 
            width={200} 
            height={150}
            className="object-contain"
          />
        </div>
        
        <div className="space-y-3">
          <Link 
            href={after} 
            className="block w-full p-2 bg-primary hover:bg-primary-dark text-white rounded-md text-sm font-medium transition-colors"
          >
            Go to Seller Dashboard
          </Link>
          
          <Link 
            href="/" 
            className="block w-full p-2 bg-white hover:bg-gray-50 text-primary border border-primary rounded-md text-sm font-medium transition-colors"
          >
            Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
} 