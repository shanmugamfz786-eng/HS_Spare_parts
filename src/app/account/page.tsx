"use client";

import React, { useState, useEffect, useTransition } from "react";
import Link from "next/link";
import { User, MapPin, Heart, ShoppingBag, LogOut, ArrowRight, Loader2, ShieldCheck, Eye, EyeOff, Store, Mail, Lock, Phone, CheckCircle2 } from "lucide-react";
import { VendorLoginForm, VendorRegisterForm } from "@/components/vendor/vendor-auth-forms";
import { getCustomerProfileAction } from "@/features/account/actions";
import { loginAction, registerAction, logoutAction } from "@/features/auth/actions";
import type { CustomerProfileDTO } from "@/features/account/schemas";

const ADMIN_ROLES = ["administrator", "super_administrator", "catalogue_manager", "order_manager"];

export default function AccountPage() {
  const [profile, setProfile] = useState<CustomerProfileDTO | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [portalType, setPortalType] = useState<"customer" | "vendor">("customer");
  const [isCustomerOnly, setIsCustomerOnly] = useState(false);
  const [vendorAuthMode, setVendorAuthMode] = useState<"login" | "register">("login");
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showRegisterPassword, setShowRegisterPassword] = useState(false);
  const [showRegisterConfirmPassword, setShowRegisterConfirmPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [isPending, startTransition] = useTransition();
  const [isRedirecting, setIsRedirecting] = useState(false);

  const loadProfile = async () => {
    setIsLoading(true);
    const result = await getCustomerProfileAction();
    if (result.success && result.data) {
      setProfile(result.data);
    } else {
      setProfile(null);
    }
    setIsLoading(false);
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("mode") === "customer") {
      setIsCustomerOnly(true);
      setPortalType("customer");
    }
    loadProfile();
  }, []);

  const handleLoginSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    setFieldErrors({});
    const formData = new FormData(e.currentTarget);

    startTransition(async () => {
      const result = await loginAction(null, formData);
      if (result.success) {
        const resData = result.data as { isAuthorizedAdmin?: boolean } | undefined;
        if (resData?.isAuthorizedAdmin) {
          setIsRedirecting(true);
          window.location.href = "/admin";
          return;
        }
        setIsRedirecting(true);
        window.location.href = "/";
        return;
      } else {
        setFormError(result.error || "Login failed.");
        if (result.fieldErrors) setFieldErrors(result.fieldErrors);
      }
    });
  };

  const handleRegisterSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    setFieldErrors({});
    const formData = new FormData(e.currentTarget);
    const passwordValue = String(formData.get("password") ?? "");
    const confirmPasswordValue = String(formData.get("confirmPassword") ?? "");

    if (passwordValue !== confirmPasswordValue) {
      setFormError("Passwords do not match.");
      setFieldErrors({ confirmPassword: ["Passwords do not match."] });
      return;
    }

    startTransition(async () => {
      const result = await registerAction(null, formData);
      if (result.success) {
        setIsRedirecting(true);
        window.location.href = "/";
        return;
      } else {
        setFormError(result.error || "Registration failed.");
        if (result.fieldErrors) setFieldErrors(result.fieldErrors);
      }
    });
  };

  const handleSignOut = () => {
    startTransition(async () => {
      await logoutAction();
      setProfile(null);
    });
  };

  if (isLoading || isRedirecting) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-24 text-center">
        <Loader2 className="w-8 h-8 animate-spin text-ember mx-auto mb-3" />
        <p className="text-xs text-gray-500">
          {isRedirecting ? "Signing in to Admin Console..." : "Loading customer account..."}
        </p>
      </div>
    );
  }

  // 1. Authenticated Customer Dashboard
  if (profile) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-gray-200">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">
              My Account
            </h1>
            <p className="text-xs text-gray-500 mt-1">
              Welcome back, <span className="text-gray-900 font-semibold">{profile.name}</span> ({profile.email})
            </p>
          </div>

          <button
            type="button"
            onClick={handleSignOut}
            disabled={isPending}
            className="btn-secondary py-2 px-4 text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto"
          >
            {isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogOut className="w-3.5 h-3.5" />}
            <span>Sign Out</span>
          </button>
        </div>

        {/* Administrator Quick Launch Banner */}
        {profile.roles?.some((r) => ADMIN_ROLES.includes(r)) && (
          <div className="mb-8 p-5 rounded-2xl bg-[#090D18] border border-gray-800 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-ember/20 border border-ember/30 flex items-center justify-center text-ember flex-shrink-0">
                <ShieldCheck className="w-6 h-6 text-ember" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-black text-white">Administrator Access Active</h2>
                  <span className="text-[10px] font-bold uppercase tracking-wider bg-ember text-white px-2 py-0.5 rounded-full">
                    Admin
                  </span>
                </div>
                <p className="text-xs text-gray-400 mt-0.5">
                  Your account has administrative privileges to manage products, categories, orders, and store settings.
                </p>
              </div>
            </div>
            <Link
              href="/admin"
              className="btn-primary py-2.5 px-5 text-xs font-bold rounded-xl whitespace-nowrap self-start sm:self-auto flex items-center gap-2 shadow-md hover:scale-[1.02] transition-transform"
            >
              <span>Launch Admin Portal</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        )}

        {/* Dashboard Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Profile Card */}
          <div className="rounded-2xl bg-white border border-gray-200/90 shadow-sm p-6 flex flex-col justify-between hover:border-gray-300 hover:shadow-md transition-all">
            <div>
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-orange-50 border border-orange-100 flex items-center justify-center text-ember">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-gray-900">Personal Profile</h2>
                  <span className="text-xs text-gray-500">Contact & login details</span>
                </div>
              </div>

              <div className="space-y-2 text-xs text-gray-600 mb-6">
                <div>
                  <span className="text-gray-500">Full Name: </span>
                  <span className="font-semibold text-gray-900">{profile.name}</span>
                </div>
                <div>
                  <span className="text-gray-500">Email: </span>
                  <span className="font-mono text-gray-900">{profile.email}</span>
                </div>
                <div>
                  <span className="text-gray-500">Phone: </span>
                  <span className="font-mono text-gray-900">{profile.phone || "Not configured"}</span>
                </div>
              </div>
            </div>

            <Link
              href="/account/profile"
              className="btn-secondary py-2 px-4 text-xs font-semibold inline-flex items-center justify-between"
            >
              <span>Edit Profile</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* Address Book Card */}
          <div className="rounded-2xl bg-white border border-gray-200/90 shadow-sm p-6 flex flex-col justify-between hover:border-gray-300 hover:shadow-md transition-all">
            <div>
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-orange-50 border border-orange-100 flex items-center justify-center text-ember">
                  <MapPin className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-gray-900">Address Book</h2>
                  <span className="text-xs text-gray-500">Manage delivery addresses</span>
                </div>
              </div>

              <p className="text-xs text-gray-500 mb-6 leading-relaxed">
                Configure your verified delivery locations across India for faster parts fulfillment.
              </p>
            </div>

            <Link
              href="/account/addresses"
              className="btn-secondary py-2 px-4 text-xs font-semibold inline-flex items-center justify-between"
            >
              <span>Manage Addresses</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* Saved Wishlist Card */}
          <div className="rounded-2xl bg-white border border-gray-200/90 shadow-sm p-6 flex flex-col justify-between hover:border-gray-300 hover:shadow-md transition-all">
            <div>
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-orange-50 border border-orange-100 flex items-center justify-center text-ember">
                  <Heart className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-gray-900">Saved Wishlist</h2>
                  <span className="text-xs text-gray-500">Items saved for later</span>
                </div>
              </div>

              <p className="text-xs text-gray-500 mb-6 leading-relaxed">
                Review your saved parts, monitor live stock levels, and add items directly to your cart.
              </p>
            </div>

            <Link
              href="/wishlist"
              className="btn-secondary py-2 px-4 text-xs font-semibold inline-flex items-center justify-between"
            >
              <span>View Wishlist</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* Orders Card */}
          <div className="rounded-2xl bg-white border border-gray-200/90 shadow-sm p-6 flex flex-col justify-between hover:border-gray-300 hover:shadow-md transition-all">
            <div>
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-orange-50 border border-orange-100 flex items-center justify-center text-ember">
                  <ShoppingBag className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-gray-900">Order History</h2>
                  <span className="text-xs text-gray-500">Past purchases & reservation status</span>
                </div>
              </div>

              <p className="text-xs text-gray-500 mb-6 leading-relaxed">
                Review your placed orders, inspect immutable item snapshots, and check payment and fulfilment timelines.
              </p>
            </div>

            <Link
              href="/account/orders"
              className="btn-secondary py-2 px-4 text-xs font-semibold inline-flex items-center justify-between"
            >
              <span>View Order History</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // 2. Unauthenticated Login / Register Form (2 Selector Boxes -> Active Portal Card)
  return (
    <div className="bg-gradient-to-b from-[#F4F6FA] via-[#F8FAFC] to-white py-10 sm:py-12 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto space-y-6">
        {!isCustomerOnly && (
          <>
            {/* Portal Header */}
            <div className="text-center max-w-2xl mx-auto space-y-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-gray-200 text-[10px] font-bold uppercase tracking-widest text-gray-600 shadow-2xs">
                <ShieldCheck className="w-3.5 h-3.5 text-ember" />
                HS Spare Parts · Account &amp; Partner Access
              </span>
              <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">
                Sign In or Create Your Account
              </h1>
              <p className="text-xs sm:text-sm text-gray-500">
                Select your account type below to continue.
              </p>
            </div>

            {/* 2 Clickable Selector Boxes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl mx-auto">
          {/* Box 1: Customer */}
          <button
            type="button"
            onClick={() => {
              setPortalType("customer");
              setFormError(null);
              setFieldErrors({});
            }}
            className={`text-left rounded-2xl p-4 sm:p-5 border-2 transition-all cursor-pointer flex items-start gap-3.5 ${
              portalType === "customer"
                ? "bg-white border-ember shadow-md ring-2 ring-ember/15"
                : "bg-white/80 border-gray-200 hover:border-gray-300 hover:bg-white"
            }`}
          >
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                portalType === "customer"
                  ? "bg-gradient-to-br from-ember to-ember-deep text-white shadow-sm"
                  : "bg-orange-50 text-ember"
              }`}
            >
              <User className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-extrabold text-gray-900">Customer</span>
                {portalType === "customer" && (
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-orange-50 text-ember border border-orange-200">
                    Selected
                  </span>
                )}
              </div>
              <p className="text-[11px] text-gray-500 mt-1 leading-relaxed">
                Shop spare parts, track orders &amp; manage saved addresses.
              </p>
            </div>
          </button>

          {/* Box 2: Vendor / Seller */}
          <button
            type="button"
            onClick={() => setPortalType("vendor")}
            className={`text-left rounded-2xl p-4 sm:p-5 border-2 transition-all cursor-pointer flex items-start gap-3.5 ${
              portalType === "vendor"
                ? "bg-white border-[#0D2448] shadow-md ring-2 ring-[#0D2448]/15"
                : "bg-white/80 border-gray-200 hover:border-gray-300 hover:bg-white"
            }`}
          >
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                portalType === "vendor"
                  ? "bg-[#0D2448] text-amber-400 shadow-sm"
                  : "bg-slate-100 text-[#0D2448]"
              }`}
            >
              <Store className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-extrabold text-gray-900">Vendor or Seller</span>
                {portalType === "vendor" && (
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-[#0D2448] border border-slate-300">
                    Selected
                  </span>
                )}
              </div>
              <p className="text-[11px] text-gray-500 mt-1 leading-relaxed">
                Supply wholesale stock, list products &amp; manage payouts.
              </p>
            </div>
          </button>
        </div>
          </>
        )}

        {/* Active Portal Sign In / Sign Up Card */}
        {portalType === "customer" ? (
          <div className="max-w-xl mx-auto rounded-2xl bg-white border border-gray-200/90 border-t-4 border-t-ember p-6 sm:p-8 shadow-lg">
            <div className="flex items-center justify-between gap-3 pb-4 mb-5 border-b border-gray-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-ember to-ember-deep text-white flex items-center justify-center shadow-sm shrink-0">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-extrabold text-gray-900">
                    {authMode === "login" ? "Customer Sign In" : "Customer Sign Up"}
                  </h2>
                  <p className="text-[11px] text-gray-500">
                    Orders, saved addresses &amp; wishlist
                  </p>
                </div>
              </div>

              <div className="inline-flex rounded-xl bg-gray-100 p-1 text-[11px] font-bold shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("login");
                    setFormError(null);
                    setFieldErrors({});
                  }}
                  className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                    authMode === "login"
                      ? "bg-white text-gray-900 shadow-xs"
                      : "text-gray-500 hover:text-gray-800"
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("register");
                    setFormError(null);
                    setFieldErrors({});
                  }}
                  className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                    authMode === "register"
                      ? "bg-white text-gray-900 shadow-xs"
                      : "text-gray-500 hover:text-gray-800"
                  }`}
                >
                  Sign Up
                </button>
              </div>
            </div>

            {formError && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                {formError}
              </div>
            )}

            {authMode === "login" ? (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      name="email"
                      required
                      placeholder="you@example.com"
                      className="w-full bg-gray-50/70 focus:bg-white border border-gray-200 rounded-xl pl-9 pr-3 py-2.5 text-xs text-gray-900 placeholder-gray-400 focus:outline-none focus:border-ember focus:ring-2 focus:ring-ember/15 transition-all"
                    />
                  </div>
                  {fieldErrors.email && (
                    <p className="text-[11px] text-red-600 mt-1">{fieldErrors.email[0]}</p>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-bold text-gray-700">
                      Password
                    </label>
                    <Link
                      href="/forgot-password"
                      className="text-[11px] text-ember hover:underline font-semibold"
                    >
                      Forgot password?
                    </Link>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showLoginPassword ? "text" : "password"}
                      name="password"
                      required
                      placeholder="Enter your password"
                      className="w-full bg-gray-50/70 focus:bg-white border border-gray-200 rounded-xl pl-9 pr-9 py-2.5 text-xs text-gray-900 placeholder-gray-400 focus:outline-none focus:border-ember focus:ring-2 focus:ring-ember/15 transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPassword((prev) => !prev)}
                      aria-label={showLoginPassword ? "Hide password" : "Show password"}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
                    >
                      {showLoginPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  {fieldErrors.password && (
                    <p className="text-[11px] text-red-600 mt-1">{fieldErrors.password[0]}</p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isPending}
                  className="w-full btn-primary py-2.5 px-4 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                >
                  {isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Sign In as Customer</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      name="name"
                      required
                      placeholder="John Doe"
                      className="w-full bg-gray-50/70 focus:bg-white border border-gray-200 rounded-xl pl-9 pr-3 py-2.5 text-xs text-gray-900 placeholder-gray-400 focus:outline-none focus:border-ember focus:ring-2 focus:ring-ember/15 transition-all"
                    />
                  </div>
                  {fieldErrors.name && (
                    <p className="text-[11px] text-red-600 mt-1">{fieldErrors.name[0]}</p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      Email Address
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        name="email"
                        required
                        placeholder="you@example.com"
                        className="w-full bg-gray-50/70 focus:bg-white border border-gray-200 rounded-xl pl-9 pr-3 py-2.5 text-xs text-gray-900 placeholder-gray-400 focus:outline-none focus:border-ember focus:ring-2 focus:ring-ember/15 transition-all"
                      />
                    </div>
                    {fieldErrors.email && (
                      <p className="text-[11px] text-red-600 mt-1">{fieldErrors.email[0]}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      Phone Number (Optional)
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="tel"
                        name="phone"
                        placeholder="9876543210"
                        className="w-full bg-gray-50/70 focus:bg-white border border-gray-200 rounded-xl pl-9 pr-3 py-2.5 text-xs text-gray-900 placeholder-gray-400 focus:outline-none focus:border-ember focus:ring-2 focus:ring-ember/15 transition-all"
                      />
                    </div>
                    {fieldErrors.phone && (
                      <p className="text-[11px] text-red-600 mt-1">{fieldErrors.phone[0]}</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      Password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type={showRegisterPassword ? "text" : "password"}
                        name="password"
                        required
                        placeholder="Min 8 characters"
                        className="w-full bg-gray-50/70 focus:bg-white border border-gray-200 rounded-xl pl-9 pr-9 py-2.5 text-xs text-gray-900 placeholder-gray-400 focus:outline-none focus:border-ember focus:ring-2 focus:ring-ember/15 transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegisterPassword((prev) => !prev)}
                        aria-label={showRegisterPassword ? "Hide password" : "Show password"}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
                      >
                        {showRegisterPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                    {fieldErrors.password && (
                      <p className="text-[11px] text-red-600 mt-1">{fieldErrors.password[0]}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      Confirm Password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type={showRegisterConfirmPassword ? "text" : "password"}
                        name="confirmPassword"
                        required
                        placeholder="Re-enter password"
                        className="w-full bg-gray-50/70 focus:bg-white border border-gray-200 rounded-xl pl-9 pr-9 py-2.5 text-xs text-gray-900 placeholder-gray-400 focus:outline-none focus:border-ember focus:ring-2 focus:ring-ember/15 transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegisterConfirmPassword((prev) => !prev)}
                        aria-label={
                          showRegisterConfirmPassword
                            ? "Hide confirm password"
                            : "Show confirm password"
                        }
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
                      >
                        {showRegisterConfirmPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                    {fieldErrors.confirmPassword && (
                      <p className="text-[11px] text-red-600 mt-1">
                        {fieldErrors.confirmPassword[0]}
                      </p>
                    )}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isPending}
                  className="w-full btn-primary py-2.5 px-4 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                >
                  {isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Create Customer Account</span>
                </button>
              </form>
            )}

            <div className="mt-6 pt-5 border-t border-gray-100 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] text-gray-600">
                {["Saved Addresses", "Order Tracking", "Genuine OEM/OES"].map((perk) => (
                  <div
                    key={perk}
                    className="flex items-center gap-1.5 bg-gray-50 rounded-lg px-2.5 py-2 border border-gray-100"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span className="font-medium truncate">{perk}</span>
                  </div>
                ))}
              </div>

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode(authMode === "login" ? "register" : "login");
                    setFormError(null);
                    setFieldErrors({});
                  }}
                  className="text-xs text-ember hover:underline font-semibold cursor-pointer"
                >
                  {authMode === "login"
                    ? "Don't have a customer account? Sign up here"
                    : "Already have a customer account? Sign in"}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="max-w-xl mx-auto rounded-2xl bg-white border border-gray-200/90 border-t-4 border-t-[#0D2448] p-6 sm:p-8 shadow-lg">
            <div className="flex items-center justify-between gap-3 pb-4 mb-5 border-b border-gray-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#0D2448] text-amber-400 flex items-center justify-center shadow-sm shrink-0">
                  <Store className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-extrabold text-gray-900">
                    {vendorAuthMode === "login" ? "Vendor Sign In" : "Vendor Sign Up"}
                  </h2>
                  <p className="text-[11px] text-gray-500">
                    Supplier &amp; marketplace seller portal
                  </p>
                </div>
              </div>

              <div className="inline-flex rounded-xl bg-gray-100 p-1 text-[11px] font-bold shrink-0">
                <button
                  type="button"
                  onClick={() => setVendorAuthMode("login")}
                  className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                    vendorAuthMode === "login"
                      ? "bg-[#0D2448] text-white shadow-xs"
                      : "text-gray-600 hover:text-gray-900"
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => setVendorAuthMode("register")}
                  className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                    vendorAuthMode === "register"
                      ? "bg-[#0D2448] text-white shadow-xs"
                      : "text-gray-600 hover:text-gray-900"
                  }`}
                >
                  Sign Up
                </button>
              </div>
            </div>

            {vendorAuthMode === "login" ? (
              <VendorLoginForm onSwitchToRegister={() => setVendorAuthMode("register")} />
            ) : (
              <VendorRegisterForm
                onSwitchToLogin={() => setVendorAuthMode("login")}
              />
            )}

            <div className="mt-6 pt-5 border-t border-gray-100 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] text-gray-600">
                {["Wholesale & Seller", "Stock & Price Sync", "Admin-Verified"].map((perk) => (
                  <div
                    key={perk}
                    className="flex items-center gap-1.5 bg-slate-50 rounded-lg px-2.5 py-2 border border-slate-100"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#0D2448] shrink-0" />
                    <span className="font-medium truncate">{perk}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
