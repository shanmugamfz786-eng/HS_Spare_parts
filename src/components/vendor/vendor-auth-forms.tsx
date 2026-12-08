"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Loader2,
  Eye,
  EyeOff,
  Building2,
  Briefcase,
  FileBadge,
  User,
  Phone,
  Mail,
  MapPin,
  Lock,
  LogIn,
  UserPlus,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Landmark,
  Info,
} from "lucide-react";
import { vendorLoginAction, vendorRegisterAction } from "@/features/vendors/portal-actions";

const INDIAN_STATES = [
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chhattisgarh",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jammu & Kashmir",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Puducherry",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
];

type BusinessTypeOption = "supplier" | "marketplace_seller" | "both";
type GstStatusOption = "not_registered" | "gst_registered";

const INPUT_CLASS =
  "w-full pl-9 pr-3 py-2.5 text-xs text-gray-900 placeholder-gray-400 border border-gray-200 rounded-xl bg-white focus:outline-none focus:border-[#0D2448] focus:ring-2 focus:ring-[#0D2448]/10 transition-all";

const INPUT_PLAIN_CLASS =
  "w-full px-3 py-2.5 text-xs text-gray-900 placeholder-gray-400 border border-gray-200 rounded-xl bg-white focus:outline-none focus:border-[#0D2448] focus:ring-2 focus:ring-[#0D2448]/10 transition-all";

const INPUT_ICON_RIGHT_CLASS =
  "w-full pl-9 pr-9 py-2.5 text-xs text-gray-900 placeholder-gray-400 border border-gray-200 rounded-xl bg-white focus:outline-none focus:border-[#0D2448] focus:ring-2 focus:ring-[#0D2448]/10 transition-all";

export function VendorLoginForm({
  onSwitchToRegister,
}: {
  onSwitchToRegister?: () => void;
}) {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const res = await vendorLoginAction(identifier, password);
    setLoading(false);

    if (!res.success) {
      setError(res.error || "Sign in failed.");
      return;
    }

    if ((res.data as { isAuthorizedAdmin?: boolean } | undefined)?.isAuthorizedAdmin) {
      window.location.href = "/admin";
      return;
    }

    router.push("/vendor/dashboard");
    router.refresh();
  };

  return (
    <div className="space-y-4">
      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="vendor-identifier"
            className="block text-xs font-bold text-gray-700 mb-1.5"
          >
            Email Address or Mobile Number
          </label>
          <div className="relative">
            <Mail className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="vendor-identifier"
              type="text"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="Enter your email or mobile number"
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="vendor-password"
            className="block text-xs font-bold text-gray-700 mb-1.5"
          >
            Password
          </label>
          <div className="relative">
            <Lock className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="vendor-password"
              type={showPassword ? "text" : "password"}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className={INPUT_ICON_RIGHT_CLASS}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs">
          <label className="flex items-center gap-2 text-gray-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="rounded border-gray-300 text-[#0D2448] focus:ring-[#0D2448]"
            />
            <span>Remember me</span>
          </label>
          <Link href="/forgot-password" className="font-semibold text-[#0D2448] hover:underline">
            Forgot Password?
          </Link>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full py-2.5 px-4 rounded-xl bg-[#0D2448] hover:bg-[#143366] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-50"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
          <span>Login</span>
        </button>
      </form>

      <div className="relative flex items-center justify-center text-[11px] text-gray-400">
        <span className="bg-white px-2 z-10 font-semibold">OR</span>
        <div className="absolute inset-x-0 top-1/2 border-t border-gray-200" />
      </div>

      <div className="text-center">
        {onSwitchToRegister ? (
          <button
            type="button"
            onClick={onSwitchToRegister}
            className="inline-flex items-center justify-center gap-1.5 text-xs font-bold text-[#0D2448] hover:underline cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>New Vendor? Register Here</span>
          </button>
        ) : (
          <Link
            href="/vendor/register"
            className="inline-flex items-center justify-center gap-1.5 text-xs font-bold text-[#0D2448] hover:underline"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>New Vendor? Register Here</span>
          </Link>
        )}
      </div>
    </div>
  );
}

export function VendorRegisterForm({
  onSwitchToLogin,
}: {
  compact?: boolean;
  onSwitchToLogin?: () => void;
}) {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  // Step 1: Personal Details & Login Credentials
  const [contactPerson, setContactPerson] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Step 2: Business Profile
  const [businessName, setBusinessName] = useState("");
  const [businessType, setBusinessType] = useState<BusinessTypeOption | "">("");
  const [legalName, setLegalName] = useState("");
  const [productFocus, setProductFocus] = useState("");

  // Step 3: Business & Operating Address
  const [addressLine1, setAddressLine1] = useState("");
  const [city, setCity] = useState("");
  const [district, setDistrict] = useState("");
  const [stateRegion, setStateRegion] = useState("Tamil Nadu");
  const [postalCode, setPostalCode] = useState("");

  // Step 4: Tax & Bank Settlement Details
  const [gstStatus, setGstStatus] = useState<GstStatusOption>("not_registered");
  const [gstinNumber, setGstinNumber] = useState("");
  const [bankAccountHolderName, setBankAccountHolderName] = useState("");
  const [bankName, setBankName] = useState("");
  const [bankAccountNumber, setBankAccountNumber] = useState("");
  const [confirmBankAccountNumber, setConfirmBankAccountNumber] = useState("");
  const [bankIfscCode, setBankIfscCode] = useState("");
  const [agreedTerms, setAgreedTerms] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const resolveCapabilities = (
    type: BusinessTypeOption | ""
  ): Array<"supplier" | "marketplace_seller"> => {
    if (type === "marketplace_seller") return ["marketplace_seller"];
    if (type === "both") return ["supplier", "marketplace_seller"];
    return ["supplier"];
  };

  const validateStep = (targetStep: 1 | 2 | 3 | 4): string | null => {
    if (targetStep === 1) {
      if (contactPerson.trim().length < 2) return "Please enter Owner / Contact Person Name.";
      if (phone.replace(/\D/g, "").length < 10) {
        return "Please enter a valid 10-digit Contact Mobile Number.";
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        return "Please enter a valid Email Address (Login Username).";
      }
      if (password.length < 8) {
        return "Account Password must be at least 8 characters long.";
      }
      if (password !== confirmPassword) {
        return "Passwords do not match.";
      }
    }
    if (targetStep === 2) {
      if (businessName.trim().length < 2) return "Please enter your Store / Business Name.";
      if (!businessType) return "Please select your Partnership Role.";
    }
    if (targetStep === 3) {
      if (addressLine1.trim().length < 4) {
        return "Please enter your Street Address / Unit / Building.";
      }
      if (city.trim().length < 2) return "Please enter your City / Town.";
      if (district.trim().length < 2) return "Please enter your District.";
      if (!stateRegion) return "Please select your State.";
      if (!/^\d{6}$/.test(postalCode.trim())) return "Please enter a valid 6-digit PIN Code.";
    }
    return null;
  };

  const handleNext = () => {
    const stepError = validateStep(step);
    if (stepError) {
      setError(stepError);
      return;
    }
    setError(null);
    if (step < 4) {
      setStep((prev) => (prev + 1) as 1 | 2 | 3 | 4);
    }
  };

  const handleBack = () => {
    setError(null);
    if (step > 1) {
      setStep((prev) => (prev - 1) as 1 | 2 | 3 | 4);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step < 4) {
      handleNext();
      return;
    }
    setError(null);

    if (gstStatus === "gst_registered" && gstinNumber.trim().length !== 15) {
      setError("Please enter a valid 15-character GSTIN Number.");
      return;
    }
    if (bankAccountNumber.trim() && bankAccountNumber.trim() !== confirmBankAccountNumber.trim()) {
      setError("Bank Account Numbers do not match.");
      return;
    }
    if (bankIfscCode.trim() && bankIfscCode.trim().length !== 11) {
      setError("Bank IFSC Code must be 11 alphanumeric characters.");
      return;
    }
    if (!agreedTerms) {
      setError("Please agree to the Terms & Conditions and Privacy Policy.");
      return;
    }

    setLoading(true);
    const res = await vendorRegisterAction({
      businessName,
      contactPerson,
      email,
      phone,
      password,
      capabilities: resolveCapabilities(businessType),
      companyRegistrationNumber: gstStatus === "gst_registered" ? gstinNumber.trim() : undefined,
      legalName: legalName.trim() || undefined,
      productFocus: productFocus.trim() || undefined,
      gstStatus:
        gstStatus === "gst_registered"
          ? "GST Registered (Regular)"
          : "Not Registered / Composition Scheme",
      addressLine1,
      district,
      stateRegion,
      city,
      postalCode,
      bankAccountHolderName: bankAccountHolderName.trim() || undefined,
      bankName: bankName.trim() || undefined,
      bankAccountNumber: bankAccountNumber.trim() || undefined,
      bankIfscCode: bankIfscCode.trim() || undefined,
    });
    setLoading(false);

    if (!res.success) {
      setError(res.error || "Registration failed.");
      return;
    }

    if ((res.data as { isAuthorizedAdmin?: boolean } | undefined)?.isAuthorizedAdmin) {
      window.location.href = "/admin";
      return;
    }

    router.push("/vendor/dashboard");
    router.refresh();
  };

  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;
  const steps = [
    { num: 1 as const, label: "Credentials" },
    { num: 2 as const, label: "Business" },
    { num: 3 as const, label: "Address" },
    { num: 4 as const, label: "Tax & Bank" },
  ];

  return (
    <div className="space-y-4">
      {/* Stepper Header */}
      <div className="grid grid-cols-4 gap-2">
        {steps.map((s) => {
          const isActive = step === s.num;
          const isCompleted = step > s.num;
          return (
            <button
              key={s.num}
              type="button"
              onClick={() => {
                if (s.num < step) {
                  setError(null);
                  setStep(s.num);
                }
              }}
              className={`flex flex-col items-center gap-1 rounded-xl px-2 py-2 border text-center transition-all ${
                isActive
                  ? "bg-[#0D2448] text-white border-[#0D2448] shadow-xs"
                  : isCompleted
                    ? "bg-emerald-50 text-emerald-800 border-emerald-200 cursor-pointer hover:bg-emerald-100/70"
                    : "bg-gray-50 text-gray-400 border-gray-200 cursor-default"
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full text-[10px] font-extrabold flex items-center justify-center ${
                  isActive
                    ? "bg-amber-400 text-[#0D2448]"
                    : isCompleted
                      ? "bg-emerald-600 text-white"
                      : "bg-gray-200 text-gray-600"
                }`}
              >
                {isCompleted ? "✓" : s.num}
              </span>
              <span className="text-[10px] font-bold tracking-wide">{s.label}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Step 1: Personal Details & Login Credentials */}
        {step === 1 && (
          <div className="rounded-xl border border-gray-200/80 bg-slate-50/60 p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between pb-2 border-b border-gray-200/70">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-[#0D2448] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                  1
                </span>
                <div>
                  <h3 className="text-xs font-extrabold text-gray-900 uppercase tracking-wide">
                    Personal Details &amp; Login Credentials
                  </h3>
                  <p className="text-[10px] text-gray-500">
                    Primary account contact and credentials for the HS Vendor Portal.
                  </p>
                </div>
              </div>
              <span className="text-[10px] font-semibold text-gray-500 shrink-0">Step 1 of 4</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  Owner / Contact Person Name <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <User className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={contactPerson}
                    onChange={(e) => setContactPerson(e.target.value)}
                    placeholder="Full name of contact person"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  Contact Mobile Number <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <Phone className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="10-digit Indian mobile number"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                Email Address (Login Username) <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Mail className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="vendor@yourbusiness.com"
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[11px] font-semibold text-gray-700">
                    Account Password <span className="text-red-500">*</span>
                  </label>
                  <span className="text-[10px] text-gray-400">Min 8 chars</span>
                </div>
                <div className="relative">
                  <Lock className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create secure password"
                    className={INPUT_ICON_RIGHT_CLASS}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  Confirm Password <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <Lock className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showConfirmPassword ? "text" : "password"}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className={INPUT_ICON_RIGHT_CLASS}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={
                      showConfirmPassword ? "Hide confirm password" : "Show confirm password"
                    }
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
                {confirmPassword.length > 0 && (
                  <p
                    className={`text-[10px] mt-1 font-medium flex items-center gap-1 ${
                      passwordsMatch ? "text-emerald-600" : "text-red-600"
                    }`}
                  >
                    {passwordsMatch && <CheckCircle2 className="w-3 h-3" />}
                    <span>{passwordsMatch ? "Passwords match" : "Passwords do not match"}</span>
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Step 2: Business Profile */}
        {step === 2 && (
          <div className="rounded-xl border border-gray-200/80 bg-slate-50/60 p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between pb-2 border-b border-gray-200/70">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-[#0D2448] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                  2
                </span>
                <div>
                  <h3 className="text-xs font-extrabold text-gray-900 uppercase tracking-wide">
                    Business Profile
                  </h3>
                  <p className="text-[10px] text-gray-500">
                    Store identity and spare parts partnership model on HS Spare Parts.
                  </p>
                </div>
              </div>
              <span className="text-[10px] font-semibold text-gray-500 shrink-0">Step 2 of 4</span>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                Store / Business Name <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Building2 className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="e.g. Sri Murugan Auto Spares"
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                Partnership Role <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Briefcase className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  required
                  value={businessType}
                  onChange={(e) => setBusinessType(e.target.value as BusinessTypeOption | "")}
                  className={INPUT_CLASS}
                >
                  <option value="">Select partnership type</option>
                  <option value="supplier">Wholesale Supplier (HS Stock PO)</option>
                  <option value="marketplace_seller">Marketplace Seller (Direct Listings)</option>
                  <option value="both">Both (Supplier &amp; Marketplace Seller)</option>
                </select>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[11px] font-semibold text-gray-700">
                  Registered Business Legal Name
                </label>
                <span className="text-[10px] text-gray-400">Optional</span>
              </div>
              <input
                type="text"
                value={legalName}
                onChange={(e) => setLegalName(e.target.value)}
                placeholder="e.g. Sri Murugan Automotive Enterprises Pvt Ltd"
                className={INPUT_PLAIN_CLASS}
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[11px] font-semibold text-gray-700">
                  Spare Parts &amp; Brand Focus
                </label>
                <span className="text-[10px] text-gray-400">Optional</span>
              </div>
              <textarea
                rows={2}
                value={productFocus}
                onChange={(e) => setProductFocus(e.target.value)}
                placeholder="e.g. Brake pads, suspension, clutch & filters for Maruti Suzuki, Hyundai, Tata, Mahindra"
                className={INPUT_PLAIN_CLASS}
              />
            </div>
          </div>
        )}

        {/* Step 3: Business & Operating Address */}
        {step === 3 && (
          <div className="rounded-xl border border-gray-200/80 bg-slate-50/60 p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between pb-2 border-b border-gray-200/70">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-[#0D2448] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                  3
                </span>
                <div>
                  <h3 className="text-xs font-extrabold text-gray-900 uppercase tracking-wide">
                    Business &amp; Operating Address
                  </h3>
                  <p className="text-[10px] text-gray-500">
                    Physical warehouse or store address for stock dispatch &amp; verification.
                  </p>
                </div>
              </div>
              <span className="text-[10px] font-semibold text-gray-500 shrink-0">Step 3 of 4</span>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                Street Address / Unit / Building <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <MapPin className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-3" />
                <textarea
                  rows={2}
                  required
                  value={addressLine1}
                  onChange={(e) => setAddressLine1(e.target.value)}
                  placeholder="Building name, door number, street, or industrial estate"
                  className="w-full pl-9 pr-3 py-2 text-xs text-gray-900 placeholder-gray-400 border border-gray-200 rounded-xl bg-white focus:outline-none focus:border-[#0D2448] focus:ring-2 focus:ring-[#0D2448]/10 transition-all"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  City / Town <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g. Chennai"
                  className={INPUT_PLAIN_CLASS}
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  District <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  placeholder="e.g. Chennai District"
                  className={INPUT_PLAIN_CLASS}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  State <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  value={stateRegion}
                  onChange={(e) => setStateRegion(e.target.value)}
                  className={INPUT_PLAIN_CLASS}
                >
                  <option value="">Select state</option>
                  {INDIAN_STATES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  PIN Code <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value.replace(/\D/g, ""))}
                  placeholder="6-digit PIN code"
                  className={INPUT_PLAIN_CLASS}
                />
              </div>
            </div>
          </div>
        )}

        {/* Step 4: Tax Compliance & Bank Settlement Details */}
        {step === 4 && (
          <div className="space-y-3.5">
            {/* Tax & Regulatory Compliance */}
            <div className="rounded-xl border border-gray-200/80 bg-slate-50/60 p-4 space-y-3">
              <div className="flex items-center justify-between pb-1.5 border-b border-gray-200/70">
                <div className="flex items-center gap-2">
                  <FileBadge className="w-4 h-4 text-[#0D2448]" />
                  <h3 className="text-xs font-extrabold text-gray-900 uppercase tracking-wide">
                    Tax &amp; GST Compliance
                  </h3>
                </div>
                <span className="text-[10px] font-semibold text-gray-500">Step 4 of 4</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                    GST Registration Status
                  </label>
                  <select
                    value={gstStatus}
                    onChange={(e) => setGstStatus(e.target.value as GstStatusOption)}
                    className={INPUT_PLAIN_CLASS}
                  >
                    <option value="not_registered">Not Registered / Composition Scheme</option>
                    <option value="gst_registered">GST Registered (Regular)</option>
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[11px] font-semibold text-gray-700">
                      GSTIN Number{" "}
                      {gstStatus === "gst_registered" && <span className="text-red-500">*</span>}
                    </label>
                    <span className="text-[10px] text-gray-400">15 chars</span>
                  </div>
                  <input
                    type="text"
                    maxLength={15}
                    disabled={gstStatus !== "gst_registered"}
                    required={gstStatus === "gst_registered"}
                    value={gstinNumber}
                    onChange={(e) => setGstinNumber(e.target.value.toUpperCase())}
                    placeholder="33AABCU9603R1ZM"
                    className={`${INPUT_PLAIN_CLASS} disabled:bg-gray-100 disabled:text-gray-400`}
                  />
                </div>
              </div>
            </div>

            {/* Bank & Settlement Details */}
            <div className="rounded-xl border border-gray-200/80 bg-slate-50/60 p-4 space-y-3">
              <div className="flex items-center justify-between pb-1.5 border-b border-gray-200/70">
                <div className="flex items-center gap-2">
                  <Landmark className="w-4 h-4 text-[#0D2448]" />
                  <h3 className="text-xs font-extrabold text-gray-900 uppercase tracking-wide">
                    Bank &amp; Settlement Details
                  </h3>
                </div>
                <span className="text-[10px] text-gray-400">Optional now</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                    Account Holder Name
                  </label>
                  <input
                    type="text"
                    value={bankAccountHolderName}
                    onChange={(e) => setBankAccountHolderName(e.target.value)}
                    placeholder="As on bank passbook"
                    className={INPUT_PLAIN_CLASS}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                    Bank Name
                  </label>
                  <input
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="e.g. State Bank of India, HDFC"
                    className={INPUT_PLAIN_CLASS}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                    Bank Account Number
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={bankAccountNumber}
                    onChange={(e) => setBankAccountNumber(e.target.value.replace(/\D/g, ""))}
                    placeholder="Enter account number"
                    className={INPUT_PLAIN_CLASS}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                    Confirm Account Number
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={confirmBankAccountNumber}
                    onChange={(e) => setConfirmBankAccountNumber(e.target.value.replace(/\D/g, ""))}
                    placeholder="Re-enter account number"
                    className={INPUT_PLAIN_CLASS}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[11px] font-semibold text-gray-700">
                    Bank IFSC Code
                  </label>
                  <span className="text-[10px] text-gray-400">11 alphanumeric chars</span>
                </div>
                <input
                  type="text"
                  maxLength={11}
                  value={bankIfscCode}
                  onChange={(e) => setBankIfscCode(e.target.value.toUpperCase())}
                  placeholder="e.g. SBIN0001234"
                  className={INPUT_PLAIN_CLASS}
                />
              </div>
            </div>

            {/* Admin Review Notice */}
            <div className="rounded-xl bg-amber-50/70 border border-amber-200/80 p-3 flex items-start gap-2.5 text-[11px] text-amber-900">
              <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                <strong>Administrator Review Notice:</strong> Submitting this application registers
                your business with HS Spare Parts in <strong>Pending Review</strong> status. Our
                administrator will verify your credentials before activating your vendor account.
              </p>
            </div>

            {/* Terms Checkbox */}
            <label className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer select-none pt-1">
              <input
                type="checkbox"
                checked={agreedTerms}
                onChange={(e) => setAgreedTerms(e.target.checked)}
                className="rounded border-gray-300 text-[#0D2448] focus:ring-[#0D2448]"
              />
              <span>
                I agree to the{" "}
                <Link href="/terms" className="text-[#0D2448] font-semibold hover:underline">
                  Terms &amp; Conditions
                </Link>{" "}
                and{" "}
                <Link href="/privacy" className="text-[#0D2448] font-semibold hover:underline">
                  Privacy Policy
                </Link>
              </span>
            </label>
          </div>
        )}

        {/* Navigation Buttons */}
        <div className="flex items-center gap-3">
          {step > 1 && (
            <button
              type="button"
              onClick={handleBack}
              className="px-4 py-2.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-bold text-gray-700 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
          )}

          {step < 4 ? (
            <button
              type="button"
              onClick={handleNext}
              className="flex-1 py-2.5 px-4 rounded-xl bg-[#0D2448] hover:bg-[#143366] text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
            >
              <span>Next Step</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={loading}
              className="flex-1 py-2.5 px-4 rounded-xl bg-[#0D2448] hover:bg-[#143366] text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <UserPlus className="w-4 h-4" />
              )}
              <span>Submit Vendor Registration</span>
            </button>
          )}
        </div>
      </form>

      <div className="pt-2 border-t border-gray-100 text-center text-xs text-gray-500">
        Already registered?{" "}
        {onSwitchToLogin ? (
          <button
            type="button"
            onClick={onSwitchToLogin}
            className="font-bold text-[#0D2448] hover:underline cursor-pointer"
          >
            Sign in to Vendor Portal
          </button>
        ) : (
          <Link href="/vendor/login" className="font-bold text-[#0D2448] hover:underline">
            Sign in to Vendor Portal
          </Link>
        )}
      </div>
    </div>
  );
}
