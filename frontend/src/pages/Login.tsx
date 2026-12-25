import { Clock } from "lucide-react";
import { useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { useAccount } from "../context/AccountContext";
import { useResetInventory } from "../context/InventoryContext";
import {
  ApiError,
  loginAdmin,
  loginEmployee,
  registerAdmin,
  registerEmployee,
} from "../lib/api";

type FormData = {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
  verificationCode: string;
  rememberMe: boolean;
};

type FormErrors = {
  name?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
  verificationCode?: string;
};

// The API's field names, mapped to this form's fields
const formFieldByApiField: Record<string, keyof FormErrors> = {
  name: "name",
  email: "email",
  password: "password",
  password_confirmation: "confirmPassword",
  store_code: "verificationCode",
};

// The register step that shows each field
const registerStepByField: Record<keyof FormErrors, number> = {
  name: 1,
  email: 1,
  password: 2,
  confirmPassword: 2,
  verificationCode: 3,
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const Login = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const resetInventory = useResetInventory();
  const { refresh } = useAccount();

  const userType: "admin" | "user" = searchParams.get("type") === "user" ? "user" : "admin";
  // "?mode=login" opens the login form, for example after logging out
  const [mode, setMode] = useState<"login" | "register">(
    searchParams.get("mode") === "login" ? "login" : "register"
  );
  const [step, setStep] = useState(1);

  const [formData, setFormData] = useState<FormData>({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
    verificationCode: "",
    rememberMe: false,
  });

  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  // A message about the whole form, such as a pending account or a server error
  const [formError, setFormError] = useState<string | null>(null);
  // Set after an employee registers, to show the waiting-for-approval screen
  const [pendingStoreName, setPendingStoreName] = useState<string | null>(null);

  const totalSteps = userType === "admin" ? 2 : 3;

  const getProgressWidth = () => {
    if (step === 1) return "0%";
    if (step === 2) return userType === "admin" ? "50%" : "33%";
    return "66%";
  };

  const handleChange = (field: keyof FormData, value: string | boolean) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    setFormError(null);
    // Clear error for this field on change
    if (field in errors) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field as keyof FormErrors];
        return next;
      });
    }
  };

  const validateLoginForm = (): boolean => {
    const newErrors: FormErrors = {};

    if (!formData.email.trim()) {
      newErrors.email = "Email is required";
    } else if (!EMAIL_PATTERN.test(formData.email.trim())) {
      newErrors.email = "Please enter a valid email address";
    }
    if (!formData.password) {
      newErrors.password = "Password is required";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const validateRegisterStep = (): boolean => {
    const newErrors: FormErrors = {};

    if (step === 1) {
      if (!formData.name.trim()) {
        newErrors.name = "Name is required";
      } else if (!/^[a-zA-Z\s]+$/.test(formData.name.trim())) {
        newErrors.name = "Name must consist of characters only";
      }

      if (!formData.email.trim()) {
        newErrors.email = "Email is required";
      } else if (!EMAIL_PATTERN.test(formData.email.trim())) {
        newErrors.email = "Please enter a valid email address";
      }
    }

    if (step === 2) {
      if (!formData.password) {
        newErrors.password = "Password is required";
      } else {
        const hasMinLength = formData.password.length >= 8;
        const hasNumber = /\d/.test(formData.password);
        const hasSpecialChar = /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(
          formData.password
        );

        if (!hasMinLength || !hasNumber || !hasSpecialChar) {
          newErrors.password =
            "Password must be 8 characters long and must contain a number and a special character";
        }
      }

      if (!formData.confirmPassword) {
        newErrors.confirmPassword = "Please confirm your password";
      } else if (formData.password !== formData.confirmPassword) {
        newErrors.confirmPassword = "Passwords do not match";
      }
    }

    if (step === 3) {
      if (!formData.verificationCode.trim()) {
        newErrors.verificationCode = "Verification code is required";
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Remember the role so the dashboard keeps the right variant across
  // navigation, and forget any inventory loaded for a previous account
  const rememberRole = () => {
    sessionStorage.setItem("role", userType);
    resetInventory();
    refresh();
  };

  const logIn = async () => {
    const credentials = {
      email: formData.email.trim(),
      password: formData.password,
      remember: formData.rememberMe,
    };

    if (userType === "admin") {
      const admin = await loginAdmin(credentials);
      rememberRole();
      // An admin who hasn't created their store yet finishes that first
      navigate(admin.store ? "/dashboard" : "/store-creation");
    } else {
      await loginEmployee(credentials);
      rememberRole();
      navigate("/dashboard");
    }
  };

  const register = async () => {
    const details = {
      name: formData.name.trim(),
      email: formData.email.trim(),
      password: formData.password,
      password_confirmation: formData.confirmPassword,
    };

    if (userType === "admin") {
      await registerAdmin(details);
      rememberRole();
      // A new admin sets up their store before using the dashboard
      navigate("/store-creation");
    } else {
      // The account can't log in until the store's admin approves it
      const user = await registerEmployee({
        ...details,
        store_code: formData.verificationCode.trim(),
      });
      setPendingStoreName(user.store.store_name);
    }
  };

  // Shows each field's message from the API under that field, on the register
  // step that has it. Other errors are shown above the buttons.
  const showApiError = (error: unknown) => {
    if (!(error instanceof ApiError)) {
      setFormError("Something went wrong. Please try again.");
      return;
    }

    const newErrors: FormErrors = {};
    for (const [apiField, message] of Object.entries(error.fieldErrors)) {
      const field = formFieldByApiField[apiField];
      if (field) newErrors[field] = message;
    }

    const fields = Object.keys(newErrors) as (keyof FormErrors)[];
    if (fields.length === 0) {
      setFormError(error.message);
      return;
    }

    setErrors(newErrors);
    if (mode === "register") {
      setStep(Math.min(...fields.map((field) => registerStepByField[field])));
    }
  };

  const handleNext = async () => {
    if (isSubmitting) return;

    if (mode === "login") {
      if (!validateLoginForm()) return;
    } else {
      if (!validateRegisterStep()) return;
      if (step < totalSteps) {
        setStep(step + 1);
        setErrors({});
        return;
      }
    }

    setFormError(null);
    setIsSubmitting(true);
    try {
      await (mode === "login" ? logIn() : register());
    } catch (error) {
      showApiError(error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const backToLogin = () => {
    setPendingStoreName(null);
    setMode("login");
    setStep(1);
    setFormData((prev) => ({
      ...prev,
      password: "",
      confirmPassword: "",
      verificationCode: "",
    }));
    setErrors({});
    setFormError(null);
  };

  const getButtonLabel = () => {
    if (mode === "login") return "Login";
    if (step < totalSteps) return "Next";
    return "Register";
  };

  const inputClass = (field: keyof FormErrors) =>
    `rounded-xl border h-12.5 px-4 ${
      errors[field] ? "border-warning" : "border-stroke"
    }`;

  if (pendingStoreName !== null) {
    /* ===== WAITING FOR APPROVAL (after an employee registers) ===== */
    return (
      <div className="bg-bg h-screen flex items-center justify-center">
        <div className="w-137.5 px-8 py-8 bg-containerbg rounded-2xl">
          <div className="flex flex-col items-center gap-6 text-center">
            <div className="rounded-full bg-alertfill p-4 text-alert">
              <Clock size={44} aria-hidden="true" />
            </div>
            <h1 className="text-[32px] font-bold">Waiting for approval</h1>
            <p className="text-textsecondary text-[16px]">
              Your registration was sent to{" "}
              <span className="font-bold text-textprimary">
                {pendingStoreName}
              </span>
              . The store admin needs to approve your account before you can
              log in.
            </p>
            <button
              type="button"
              onClick={backToLogin}
              className="w-full bg-accent rounded-xl text-white h-13.5 cursor-pointer"
            >
              Back to login
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-bg h-screen flex items-center justify-center">
      <div className="w-137.5 px-8 py-5 bg-containerbg rounded-2xl">
        <div className="flex flex-col justify-center gap-10.5">
          <h1 className="text-[32px] font-bold text-center">
            {mode === "login" ? "Login" : "Register"}
          </h1>

          {/* Progress Bar - only in register mode */}
          {mode === "register" && (
            <div className="w-full bg-stroke rounded-full h-1">
              <div
                className="bg-primarygreen h-1 rounded-full transition-all duration-300"
                style={{ width: getProgressWidth() }}
              />
            </div>
          )}

          <div className="flex flex-col gap-5.5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleNext();
              }}
              className=""
            >
              {mode === "login" ? (
                /* ===== LOGIN FORM (same for admin & user) ===== */
                <>
                  <div className="flex flex-col gap-2">
                    <label htmlFor="login-email">
                      Email<span className="text-warning">*</span>
                    </label>
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      placeholder="your@email.com"
                      value={formData.email}
                      onChange={(e) => handleChange("email", e.target.value)}
                      className={inputClass("email")}
                    />
                    {errors.email && (
                      <p className="text-[14px] text-warning">{errors.email}</p>
                    )}
                  </div>

                  <div className="flex flex-col gap-2 pt-5">
                    <label htmlFor="login-password">
                      Password<span className="text-warning">*</span>
                    </label>
                    <input
                      id="login-password"
                      type="password"
                      placeholder="your password"
                      value={formData.password}
                      onChange={(e) => handleChange("password", e.target.value)}
                      className={inputClass("password")}
                    />
                    {errors.password && (
                      <p className="text-[14px] text-warning">
                        {errors.password}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 pt-5">
                    <input
                      type="checkbox"
                      id="remember-me"
                      checked={formData.rememberMe}
                      onChange={(e) =>
                        handleChange("rememberMe", e.target.checked)
                      }
                      className="w-4 h-4"
                    />
                    <label htmlFor="remember-me" className="text-[16px]">
                      Remember me
                    </label>
                  </div>
                </>
              ) : step === 1 ? (
                /* ===== REGISTER STEP 1: Name & Email (admin & user) ===== */
                <>
                  <div className="flex flex-col gap-2">
                    <label htmlFor="reg-name">
                      Name<span className="text-warning">*</span>
                    </label>
                    <input
                      id="reg-name"
                      type="text"
                      placeholder="your name"
                      value={formData.name}
                      onChange={(e) => handleChange("name", e.target.value)}
                      className={inputClass("name")}
                    />
                    {errors.name ? (
                      <p className="text-[14px] text-warning">{errors.name}</p>
                    ) : (
                      <p className="text-[14px]">
                        name must consist of characters only
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col gap-2 pt-5">
                    <label htmlFor="reg-email">
                      Email<span className="text-warning">*</span>
                    </label>
                    <input
                      id="reg-email"
                      type="text"
                      placeholder="your@email.com"
                      value={formData.email}
                      onChange={(e) => handleChange("email", e.target.value)}
                      className={inputClass("email")}
                    />
                    {errors.email && (
                      <p className="text-[14px] text-warning">{errors.email}</p>
                    )}
                  </div>
                </>
              ) : step === 2 ? (
                /* ===== REGISTER STEP 2: Password (admin & user) ===== */
                <>
                  <div className="flex flex-col gap-2">
                    <label htmlFor="reg-password">
                      Password<span className="text-warning">*</span>
                    </label>
                    <input
                      id="reg-password"
                      type="password"
                      placeholder="your password"
                      value={formData.password}
                      onChange={(e) => handleChange("password", e.target.value)}
                      className={inputClass("password")}
                    />
                    {errors.password ? (
                      <p className="text-[14px] text-warning">
                        {errors.password}
                      </p>
                    ) : (
                      <p className="text-[14px]">
                        Password must be 8 characters long and must contain a
                        number and a special character
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col gap-2 pt-5">
                    <label htmlFor="reg-confirm-password">
                      Confirm Password<span className="text-warning">*</span>
                    </label>
                    <input
                      id="reg-confirm-password"
                      type="password"
                      placeholder="confirm your password"
                      value={formData.confirmPassword}
                      onChange={(e) =>
                        handleChange("confirmPassword", e.target.value)
                      }
                      className={inputClass("confirmPassword")}
                    />
                    {errors.confirmPassword && (
                      <p className="text-[14px] text-warning">
                        {errors.confirmPassword}
                      </p>
                    )}
                  </div>
                </>
              ) : (
                /* ===== REGISTER STEP 3: Store Verification Code (user only) ===== */
                <>
                  <div className="flex flex-col gap-2">
                    <label htmlFor="reg-verification">
                      Store Verification Code
                      <span className="text-warning">*</span>
                    </label>
                    <input
                      id="reg-verification"
                      type="text"
                      placeholder="enter verification code"
                      value={formData.verificationCode}
                      onChange={(e) =>
                        handleChange("verificationCode", e.target.value)
                      }
                      className={inputClass("verificationCode")}
                    />
                    {errors.verificationCode && (
                      <p className="text-[14px] text-warning">
                        {errors.verificationCode}
                      </p>
                    )}
                  </div>
                </>
              )}
            </form>

            {/* Account type notice - only in register mode */}
            {mode === "register" && (
              <div className="text-accent text-center bg-secaccent py-4 rounded-[10px]">
                <p>
                  This account will be registered as{" "}
                  <span className="font-bold">
                    {userType === "admin" ? "Admin" : "Employee"}
                  </span>
                </p>
              </div>
            )}

            {formError && (
              <p role="alert" className="text-[14px] text-warning text-center">
                {formError}
              </p>
            )}

            <div className="flex flex-col justify-center gap-2">
              {mode === "register" && step > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setStep(step - 1);
                    setErrors({});
                    setFormError(null);
                  }}
                  className="w-full border border-accent rounded-xl text-accent h-13.5"
                >
                  Back
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleNext()}
                disabled={isSubmitting}
                className="w-full bg-accent rounded-xl text-white h-13.5 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {getButtonLabel()}
              </button>

              <p className="text-center">
                {mode === "login" ? (
                  <>
                    Didn't have an account?{" "}
                    <button
                      type="button"
                      onClick={() => {
                        setMode("register");
                        setStep(1);
                        setFormData({
                          name: "",
                          email: "",
                          password: "",
                          confirmPassword: "",
                          verificationCode: "",
                          rememberMe: false,
                        });
                        setErrors({});
                        setFormError(null);
                      }}
                      className="text-accent font-normal text-[16px]"
                    >
                      Register here
                    </button>
                  </>
                ) : (
                  <>
                    already have an account?{" "}
                    <button
                      type="button"
                      onClick={() => {
                        setMode("login");
                        setFormData({
                          name: "",
                          email: "",
                          password: "",
                          confirmPassword: "",
                          verificationCode: "",
                          rememberMe: false,
                        });
                        setErrors({});
                        setFormError(null);
                      }}
                      className="text-accent font-normal text-[16px]"
                    >
                      Sign in here
                    </button>
                  </>
                )}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;