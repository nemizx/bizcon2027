import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
  EventSettings,
  PickupDropOptionType,
  RegistrationCategory,
  StayOptionType,
} from '../types/bizcon';
import {
  INDIA_CITIES_DIRECTORY,
  INDIAN_STATES_LIST,
  INDUSTRIES_LIST,
} from '../data/indiaGeoData';
import { BizconLogoLockup, MigOfficialCrest } from './BrandGraphics';
import {
  X,
  Upload,
  Check,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
  Lock,
  UserCheck,
  Camera,
  RefreshCw,
  ChevronDown,
  Building2,
  Car,
  ShieldCheck,
  Smartphone,
  Mail,
} from 'lucide-react';

declare global {
  interface Window {
    initSendOTP?: (config: Record<string, any>) => void;
    sendOtp?: (
      identifier: string,
      success?: (data: any) => void,
      failure?: (error: any) => void
    ) => void;
    retryOtp?: (
      channel: string | null,
      success?: (data: any) => void,
      failure?: (error: any) => void,
      reqId?: string
    ) => void;
    verifyOtp?: (
      otp: string | number,
      success?: (data: any) => void,
      failure?: (error: any) => void,
      reqId?: string
    ) => void;
    getWidgetData?: () => any;
    isCaptchaVerified?: () => boolean;
  }
}

function formatMobileForMsg91(rawPhone: string): string {
  const digits = String(rawPhone || '').replace(/[^\d]/g, '');
  if (digits.length === 10) {
    return `91${digits}`;
  }
  return digits;
}

interface RegistrationWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: EventSettings;
  categories: RegistrationCategory[];
  initialCategoryId?: string;
  onRegistrationCreated: (opaqueToken: string) => void;
}

export const STAY_OPTIONS: {
  id: StayOptionType;
  title: string;
  subtitle: string;
  feeInr: number;
}[] = [
  {
    id: 'NONE',
    title: 'Without Accommodation (Conclave Pass Only)',
    subtitle: 'Full access to the 2-day event, keynotes, masterclasses & networking dinner; excluding stay.',
    feeInr: 0,
  },
  {
    id: 'FLAME_UNIVERSITY',
    title: 'Option 1: FLAME University Campus Stay',
    subtitle: 'Includes stay on the night of 8 January 2027 at FLAME University campus (₹2,000 + 18% GST).',
    feeInr: 2000,
  },
  {
    id: 'OXFORD_GOLF_CLUB',
    title: 'Option 2: Oxford Golf Club / Resort Stay',
    subtitle: 'Includes stay on the night of 8 January 2027 at Oxford Golf Club / Resort (₹5,000 + 18% GST).',
    feeInr: 5000,
  },
];

export const PICKUP_DROP_OPTIONS: {
  id: PickupDropOptionType;
  label: string;
}[] = [
  {
    id: 'PUNE_AIRPORT',
    label: 'Yes — Request Complimentary Pickup & Drop from Pune Airport (PNQ)',
  },
  {
    id: 'PUNE_STATION',
    label: 'Yes — Request Complimentary Pickup & Drop from Pune Railway Station',
  },
  {
    id: 'REQUEST_LATER',
    label: 'Yes — Request Complimentary Pickup & Drop (Travel details to be shared later)',
  },
  {
    id: 'NONE',
    label: 'No — I will arrange my own transport to FLAME University, Pune',
  },
];

export const RegistrationWizardModal: React.FC<RegistrationWizardModalProps> = ({
  isOpen,
  onClose,
  settings,
  categories,
  initialCategoryId,
  onRegistrationCreated,
}) => {
  const activeCategories = useMemo(
    () => categories.filter((c) => c.active),
    [categories]
  );

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    initialCategoryId || activeCategories[0]?.id || 'cat_member'
  );

  useEffect(() => {
    if (initialCategoryId) {
      setSelectedCategoryId(initialCategoryId);
    }
  }, [initialCategoryId]);

  // 3 Separate Name Fields (First Name, Middle Name, Last Name)
  const [firstName, setFirstName] = useState<string>('');
  const [middleName, setMiddleName] = useState<string>('');
  const [lastName, setLastName] = useState<string>('');

  const fullName = useMemo(
    () =>
      [firstName.trim(), middleName.trim(), lastName.trim()]
        .filter(Boolean)
        .join(' '),
    [firstName, middleName, lastName]
  );

  // Contact & Professional Fields
  const [email, setEmail] = useState<string>('');
  const [phone, setPhone] = useState<string>('');
  const [profileImageData, setProfileImageData] = useState<string>('');
  const [company, setCompany] = useState<string>('');
  const [gstin, setGstin] = useState<string>('');
  const [migMemberNumber, setMigMemberNumber] = useState<string>('');
  const [designation, setDesignation] = useState<string>('');
  const [industry, setIndustry] = useState<string>(INDUSTRIES_LIST[0]);

  // Fixed Searchable State Combobox Dropdown & Searchable City Input
  const [state, setState] = useState<string>('Maharashtra');
  const [stateFilterQuery, setStateFilterQuery] = useState<string>('');
  const [isStateDropdownOpen, setIsStateDropdownOpen] = useState<boolean>(false);
  const stateDropdownRef = useRef<HTMLDivElement | null>(null);

  const [city, setCity] = useState<string>('Pune');
  const [showCitySuggestions, setShowCitySuggestions] = useState<boolean>(false);

  // Live Camera Selfie Capture State
  const [isCameraOpen, setIsCameraOpen] = useState<boolean>(false);
  const [cameraFacingMode, setCameraFacingMode] = useState<'user' | 'environment'>('user');
  const [cameraError, setCameraError] = useState<string>('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);

  // Payment Phase Add-ons: Stay & Pickup/Drop (Before TnC Dropdown)
  const [stayOption, setStayOption] = useState<StayOptionType>('NONE');
  const [pickupDropOption, setPickupDropOption] =
    useState<PickupDropOptionType>('PUNE_AIRPORT');

  // Privacy & Consent Fields
  const [consentProcessing, setConsentProcessing] = useState<boolean>(true);
  const [consentTerms, setConsentTerms] = useState<boolean>(true);
  const [consentPublicProfile, setConsentPublicProfile] = useState<boolean>(true);
  const [consentPublicPhoto, setConsentPublicPhoto] = useState<boolean>(true);
  const [showTermsModal, setShowTermsModal] = useState<boolean>(false);

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  // MSG91 OTP Verification State (One verification — Mobile SMS or Email — is enough)
  const [otpTargetType, setOtpTargetType] = useState<'MOBILE' | 'EMAIL'>('MOBILE');
  const [otpSent, setOtpSent] = useState<boolean>(false);
  const [otpInput, setOtpInput] = useState<string>('');
  const [otpReqId, setOtpReqId] = useState<string>('');
  const [otpLoading, setOtpLoading] = useState<boolean>(false);
  const [otpFeedback, setOtpFeedback] = useState<string>('');
  const [otpError, setOtpError] = useState<string>('');
  const [fallbackOtpPreview, setFallbackOtpPreview] = useState<string>('');
  const [usingMsg91LiveWidget, setUsingMsg91LiveWidget] = useState<boolean>(false);
  const [otpVerificationToken, setOtpVerificationToken] = useState<string>('');
  const [verifiedIdentifier, setVerifiedIdentifier] = useState<string>('');
  const [verifiedChannelLabel, setVerifiedChannelLabel] = useState<'SMS' | 'EMAIL' | null>(null);
  const [msg91Ready, setMsg91Ready] = useState<boolean>(false);

  const normalizedCurrentMobile = useMemo(() => formatMobileForMsg91(phone), [phone]);
  const normalizedCurrentEmail = useMemo(() => email.trim().toLowerCase(), [email]);

  // One verification is enough: check if verifiedIdentifier matches either current mobile OR current email
  const isContactVerified = useMemo(() => {
    if (!otpVerificationToken || !verifiedIdentifier) return false;
    return (
      verifiedIdentifier === normalizedCurrentMobile ||
      verifiedIdentifier === normalizedCurrentEmail
    );
  }, [otpVerificationToken, verifiedIdentifier, normalizedCurrentMobile, normalizedCurrentEmail]);

  // Initialize MSG91 OTP Provider Script (https://verify.msg91.com/otp-provider.js) with exposeMethods: true
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const setupMsg91Widget = async () => {
      try {
        const res = await fetch('/api/otp/config');
        const cfg = res.ok
          ? await res.json()
          : { widgetId: '366b44653169373430323239', tokenAuth: '' };

        if (cancelled) return;

        const initWidget = () => {
          if (typeof window.initSendOTP === 'function') {
            const configuration = {
              widgetId: cfg.widgetId || '366b44653169373430323239',
              tokenAuth: cfg.tokenAuth || '',
              exposeMethods: true,
              captchaRenderId: 'msg91-captcha-render',
              success: (_data: any) => {
                // Handled directly in window.verifyOtp callback to avoid duplicate events
              },
              failure: (_err: any) => {
                // Handled directly in window.verifyOtp callback to avoid duplicate events
              },
            };
            try {
              window.initSendOTP(configuration);
              setMsg91Ready(true);
            } catch {
              // fallback ready
            }
          }
        };

        const existingScript = document.getElementById('msg91-otp-provider-script') as HTMLScriptElement | null;
        if (existingScript) {
          initWidget();
        } else {
          const script = document.createElement('script');
          script.id = 'msg91-otp-provider-script';
          script.type = 'text/javascript';
          script.src = 'https://verify.msg91.com/otp-provider.js';
          script.async = true;
          script.onload = () => {
            if (!cancelled) initWidget();
          };
          document.body.appendChild(script);
        }
      } catch {
        // fallback ready
      }
    };

    setupMsg91Widget();
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const getActiveTargetIdentifier = (): string | null => {
    if (otpTargetType === 'MOBILE') {
      const digits = phone.replace(/[^\d]/g, '');
      if (digits.length < 10) {
        setOtpError('Enter a valid 10-digit mobile number first.');
        return null;
      }
      return formatMobileForMsg91(phone);
    } else {
      const cleanMail = email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanMail)) {
        setOtpError('Enter a valid email address first.');
        return null;
      }
      return cleanMail;
    }
  };

  const triggerServerFallbackOtp = async (identifier: string, channelCode: string | null) => {
    const res = await fetch('/api/otp/send-fallback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, channel: channelCode }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to send OTP.');
    }
    setUsingMsg91LiveWidget(false);
    setOtpReqId(data.reqId || '');
    setFallbackOtpPreview(data.otpPreview || '');
    setOtpSent(true);
    setOtpFeedback(
      `OTP sent to ${identifier} (${otpTargetType === 'MOBILE' ? 'SMS' : 'Email'}).`
    );
  };

  // 2. SendOTP — window.sendOtp(identifier, successCallback, failureCallback)
  const handleSendOtp = async () => {
    setOtpError('');
    setOtpFeedback('');
    const identifier = getActiveTargetIdentifier();
    if (!identifier) return;

    setOtpLoading(true);

    if (typeof window.sendOtp === 'function' && msg91Ready) {
      let handled = false;
      const timeoutId = window.setTimeout(async () => {
        if (handled) return;
        handled = true;
        try {
          await triggerServerFallbackOtp(identifier, otpTargetType === 'MOBILE' ? '11' : '3');
        } catch (err: any) {
          setOtpError(err?.message || 'Unable to send OTP.');
        } finally {
          setOtpLoading(false);
        }
      }, 3500);

      try {
        window.sendOtp(
          identifier,
          (data: any) => {
            if (handled) return;
            handled = true;
            window.clearTimeout(timeoutId);
            const extractedReqId =
              typeof data?.message === 'string'
                ? data.message
                : typeof data?.reqId === 'string'
                ? data.reqId
                : '';
            setUsingMsg91LiveWidget(true);
            setFallbackOtpPreview('');
            if (extractedReqId) setOtpReqId(extractedReqId);
            setOtpSent(true);
            setOtpFeedback(
              `OTP sent to ${identifier} via MSG91 ${otpTargetType === 'MOBILE' ? 'SMS' : 'Email'}.`
            );
            setOtpLoading(false);
          },
          async (_err: any) => {
            if (handled) return;
            handled = true;
            window.clearTimeout(timeoutId);
            try {
              await triggerServerFallbackOtp(identifier, otpTargetType === 'MOBILE' ? '11' : '3');
            } catch (fallbackErr: any) {
              setOtpError(fallbackErr?.message || 'Error occurred while sending OTP.');
            } finally {
              setOtpLoading(false);
            }
          }
        );
        return;
      } catch {
        window.clearTimeout(timeoutId);
      }
    }

    try {
      await triggerServerFallbackOtp(identifier, otpTargetType === 'MOBILE' ? '11' : '3');
    } catch (err: any) {
      setOtpError(err?.message || 'Unable to send OTP.');
    } finally {
      setOtpLoading(false);
    }
  };

  // 3. RetryOTP — window.retryOtp(channelValue, successCallback, failureCallback, reqId)
  // Channels: Default (null), Sms ('11'), Voice ('4'), Email ('3'), WhatsApp ('12')
  const handleRetryOtp = async (channelValue: string | null, label: string) => {
    setOtpError('');
    setOtpFeedback('');
    const identifier = getActiveTargetIdentifier();
    if (!identifier) return;

    setOtpLoading(true);

    if (usingMsg91LiveWidget && typeof window.retryOtp === 'function') {
      try {
        window.retryOtp(
          channelValue,
          (data: any) => {
            const nextReqId =
              typeof data?.message === 'string' ? data.message : otpReqId;
            if (nextReqId) setOtpReqId(nextReqId);
            setOtpFeedback(`OTP resent via ${label}.`);
            setOtpLoading(false);
          },
          async (_err: any) => {
            try {
              await triggerServerFallbackOtp(identifier, channelValue);
              setOtpFeedback(`OTP resent via ${label}.`);
            } catch (e: any) {
              setOtpError(e?.message || 'Unable to resend OTP.');
            } finally {
              setOtpLoading(false);
            }
          },
          otpReqId || undefined
        );
        return;
      } catch {
        // fall through
      }
    }

    try {
      await triggerServerFallbackOtp(identifier, channelValue);
      setOtpFeedback(`OTP resent via ${label}.`);
    } catch (err: any) {
      setOtpError(err?.message || 'Unable to resend OTP.');
    } finally {
      setOtpLoading(false);
    }
  };

  // 4. VerifyOTP — window.verifyOtp(otpValue, successCallback, failureCallback, reqId)
  // Followed by server-side verification at POST /api/otp/verify-token
  const finalizeServerTokenVerification = async (
    identifier: string,
    accessToken: string | null,
    enteredOtp: string
  ) => {
    const res = await fetch('/api/otp/verify-token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier,
        accessToken,
        otp: enteredOtp,
        reqId: otpReqId,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'OTP verification failed.');
    }
    setOtpVerificationToken(data.otpVerificationToken);
    setVerifiedIdentifier(identifier);
    setVerifiedChannelLabel(identifier.includes('@') ? 'EMAIL' : 'SMS');
    setOtpFeedback(
      `Verified ${identifier.includes('@') ? 'Email' : 'Mobile'} (${identifier})!`
    );
    setOtpError('');
    setError('');
  };

  const handleVerifyOtp = async () => {
    setOtpError('');
    const cleanCode = otpInput.trim();
    if (cleanCode.length < 4) {
      setOtpError('Please enter the OTP code received.');
      return;
    }
    const identifier = getActiveTargetIdentifier();
    if (!identifier) return;

    setOtpLoading(true);

    if (usingMsg91LiveWidget && typeof window.verifyOtp === 'function') {
      try {
        window.verifyOtp(
          cleanCode,
          async (data: any) => {
            // Extract JWT access-token from MSG91 verifyOtp response
            const jwtToken =
              typeof data === 'string'
                ? data
                : data?.message || data?.token || data?.access_token || JSON.stringify(data);
            try {
              await finalizeServerTokenVerification(identifier, jwtToken, cleanCode);
            } catch (err: any) {
              setOtpError(err?.message || 'Server access-token verification failed.');
            } finally {
              setOtpLoading(false);
            }
          },
          (err: any) => {
            setOtpError(
              err?.message || 'Invalid OTP entered. Please check and try again.'
            );
            setOtpLoading(false);
          },
          otpReqId || undefined
        );
        return;
      } catch {
        // fall through
      }
    }

    try {
      await finalizeServerTokenVerification(identifier, null, cleanCode);
    } catch (err: any) {
      setOtpError(err?.message || 'Invalid or expired OTP.');
    } finally {
      setOtpLoading(false);
    }
  };

  const stopCameraStream = useCallback(() => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
    }
    setIsCameraOpen(false);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      stopCameraStream();
    }
    return () => {
      stopCameraStream();
    };
  }, [isOpen, stopCameraStream]);

  // Close state dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        stateDropdownRef.current &&
        !stateDropdownRef.current.contains(event.target as Node)
      ) {
        setIsStateDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const startSelfieCamera = useCallback(
    async (facing: 'user' | 'environment' = cameraFacingMode) => {
      setCameraError('');
      try {
        if (cameraStreamRef.current) {
          cameraStreamRef.current.getTracks().forEach((track) => track.stop());
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: facing,
            width: { ideal: 720 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        cameraStreamRef.current = stream;
        setIsCameraOpen(true);
        setTimeout(() => {
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            videoRef.current.play().catch(() => {});
          }
        }, 50);
      } catch {
        setCameraError(
          'Unable to access camera. Please allow browser camera permission or use Upload Photograph.'
        );
        setIsCameraOpen(false);
      }
    },
    [cameraFacingMode]
  );

  const captureSelfieFrame = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setCameraError('Camera stream is still warming up. Please try again in a moment.');
      return;
    }
    const canvas = document.createElement('canvas');
    const size = 600;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Center-crop square frame from video
    const minSide = Math.min(video.videoWidth, video.videoHeight);
    const sx = (video.videoWidth - minSide) / 2;
    const sy = (video.videoHeight - minSide) / 2;

    if (cameraFacingMode === 'user') {
      // Mirror front-facing selfie naturally
      ctx.translate(size, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, sx, sy, minSide, minSide, 0, 0, size, size);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    setProfileImageData(dataUrl);
    setError('');
    stopCameraStream();
  };

  const selectedCategory = useMemo(
    () =>
      activeCategories.find((c) => c.id === selectedCategoryId) ||
      activeCategories[0],
    [activeCategories, selectedCategoryId]
  );

  const isMigMemberCategory = useMemo(() => {
    if (!selectedCategory) return false;
    const catName = selectedCategory.name.toLowerCase();
    return (
      selectedCategory.id === 'cat_member' ||
      catName.includes('mig member') ||
      (catName.includes('member') && !catName.includes('non-member'))
    );
  }, [selectedCategory]);

  // Prices are strictly what you see (no discounting) + 18% GST everywhere
  const basePassFeeInr = selectedCategory?.fee_inr ?? 5000;
  const selectedStayObj =
    STAY_OPTIONS.find((s) => s.id === stayOption) || STAY_OPTIONS[0];
  const stayFeeInr = selectedStayObj.feeInr;
  const subtotalBeforeGstInr = basePassFeeInr + stayFeeInr;
  const gstAmountInr = Math.round(subtotalBeforeGstInr * 0.18);
  const totalPayableWithGstInr = subtotalBeforeGstInr + gstAmountInr;

  const sortedStates = useMemo(
    () => [...INDIAN_STATES_LIST].sort((a, b) => a.localeCompare(b)),
    []
  );

  const filteredStates = useMemo(() => {
    const q = stateFilterQuery.trim().toLowerCase();
    if (!q) return sortedStates;
    return sortedStates.filter((s) => s.toLowerCase().includes(q));
  }, [stateFilterQuery, sortedStates]);

  const matchingCities = useMemo(() => {
    const q = city.trim().toLowerCase();
    const stateMatches = INDIA_CITIES_DIRECTORY.filter(
      (c) => !state || c.state.toLowerCase() === state.toLowerCase()
    );
    const pool = stateMatches.length > 0 ? stateMatches : INDIA_CITIES_DIRECTORY;
    if (!q) return pool.slice(0, 12);
    return pool.filter((c) => c.city.toLowerCase().includes(q)).slice(0, 12);
  }, [city, state]);

  if (!isOpen) return null;

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (PNG, JPG, WEBP).');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxDim = 600;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          setProfileImageData(canvas.toDataURL('image/jpeg', 0.88));
          setError('');
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const generateDefaultAvatar = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 480;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    const grad = ctx.createLinearGradient(0, 0, 480, 480);
    grad.addColorStop(0, '#220E63');
    grad.addColorStop(1, '#120638');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 480, 480);
    ctx.strokeStyle = '#00AEEF';
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, 460, 460);
    const initials = (
      [firstName, lastName]
        .filter(Boolean)
        .map((s) => s.trim()[0])
        .join('') || 'MB'
    )
      .slice(0, 2)
      .toUpperCase();
    ctx.fillStyle = '#00AEEF';
    ctx.font = '800 160px "Big Shoulders Display", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials, 240, 248);
    return canvas.toDataURL('image/png');
  };

  const validateStep2 = () => {
    if (firstName.trim().length < 1) {
      setError('Please enter your First Name.');
      return false;
    }
    if (lastName.trim().length < 1) {
      setError('Please enter your Last Name.');
      return false;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return false;
    }
    const digits = phone.replace(/[^\d]/g, '');
    if (digits.length < 10) {
      setError('Please enter a valid 10-digit mobile number.');
      return false;
    }
    if (!isContactVerified) {
      setError(
        'Please verify either your Mobile Number (SMS) or Email Address with OTP before continuing (1 verification is sufficient).'
      );
      return false;
    }
    if (!company.trim() || !designation.trim() || !industry.trim()) {
      setError(
        'Please enter your company/organisation name, designation, and industry.'
      );
      return false;
    }
    if (!state.trim() || !city.trim()) {
      setError('Please select both your Indian State and City.');
      return false;
    }
    if (!profileImageData) {
      setError(
        'Please upload a profile photograph, take a live selfie, or click "Use Initials Portrait" for your #IRegistered badge.'
      );
      return false;
    }
    stopCameraStream();
    setError('');
    return true;
  };

  const handleSubmitRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consentProcessing || !consentTerms) {
      setError(
        'Please accept the mandatory registration processing consent and event terms.'
      );
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/registrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          first_name: firstName.trim(),
          middle_name: middleName.trim(),
          last_name: lastName.trim(),
          full_name: fullName,
          email: email.trim(),
          phone: phone.trim(),
          company: company.trim(),
          gstin: gstin.trim().toUpperCase(),
          mig_member_number: isMigMemberCategory ? migMemberNumber.trim() : '',
          designation: designation.trim(),
          industry,
          city: city.trim(),
          state: state.trim(),
          category_id: selectedCategory?.id,
          stay_option: stayOption,
          pickup_drop_option: pickupDropOption,
          profile_image_data: profileImageData,
          consent_processing: consentProcessing,
          consent_terms: consentTerms,
          consent_public_profile: consentPublicProfile,
          consent_public_photo: consentPublicProfile && consentPublicPhoto,
          otp_verification_token: otpVerificationToken,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (res.status === 409 && data.existingToken) {
          onRegistrationCreated(data.existingToken);
          return;
        }
        setError(data.error || 'Unable to submit registration.');
        return;
      }

      onRegistrationCreated(data.opaqueQrToken);
    } catch (err: any) {
      setError(err?.message || 'Network error while creating registration.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-6 overflow-y-auto">
      <div className="relative w-full max-w-3xl bg-[#130738] border-2 border-[#00AEEF] rounded-lg shadow-2xl overflow-hidden my-auto">
        {/* Top Bar Header */}
        <div className="bg-[#1C0B50] px-6 py-4 border-b border-[#00AEEF]/30 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <BizconLogoLockup size="sm" bizconLogoUrl={settings.bizcon_logo_url} />
            <div className="hidden sm:block border-l border-white/15 pl-4">
              <div className="text-[11px] font-mono uppercase text-[#00AEEF]">
                OFFICIAL DELEGATE REGISTRATION
              </div>
              <div className="text-xs text-slate-300">
                {settings.dates_display} · {settings.venue_name}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <MigOfficialCrest size="sm" migLogoUrl={settings.mig_logo_url} />
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-300 hover:text-white rounded bg-white/5"
              aria-label="Close registration modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* If Registration Closed by Admin */}
        {!settings.registration_open ? (
          <div className="p-10 text-center space-y-4">
            <Lock className="w-12 h-12 text-[#E11D74] mx-auto" />
            <h3 className="font-display text-3xl font-extrabold uppercase text-white">
              ONLINE REGISTRATION CURRENTLY CLOSED
            </h3>
            <p className="text-sm text-slate-300 max-w-lg mx-auto">
              {settings.registration_closed_message}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2.5 bg-[#00AEEF] text-[#0B0426] font-bold text-xs uppercase tracking-wider rounded"
            >
              Return to Website
            </button>
          </div>
        ) : (
          <div className="p-6 sm:p-8 max-h-[84vh] overflow-y-auto">
            {/* Step Progress Indicator */}
            <div className="grid grid-cols-3 gap-2 mb-6">
              {[
                { num: 1, title: '1. Select Category' },
                { num: 2, title: '2. Delegate Profile' },
                { num: 3, title: '3. Stay, PnD & Payment' },
              ].map((s) => (
                <div
                  key={s.num}
                  className={`px-3 py-2 rounded border text-xs font-bold uppercase tracking-wider transition-colors ${
                    step === s.num
                      ? 'bg-[#00AEEF] text-[#0B0426] border-[#00AEEF]'
                      : step > s.num
                      ? 'bg-[#1D0D52] text-[#CCFF00] border-[#CCFF00]/40'
                      : 'bg-[#170942] text-slate-400 border-white/10'
                  }`}
                >
                  {s.title}
                </div>
              ))}
            </div>

            {error && (
              <div className="mb-5 flex items-start gap-2.5 bg-[#3B0A26] border border-[#E11D74] text-white px-4 py-3 rounded text-xs">
                <AlertCircle className="w-4 h-4 text-[#E11D74] shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* STEP 1: CATEGORY SELECTION (NO DISCOUNTING — TRANSPARENT + 18% GST) */}
            {step === 1 && (
              <div className="space-y-5">
                <div>
                  <h3 className="font-display text-3xl font-extrabold uppercase text-white">
                    SELECT CATEGORY &gt;&gt;
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {activeCategories.map((cat) => {
                    const isSelected = selectedCategory?.id === cat.id;
                    const gstForCat = Math.round(cat.fee_inr * 0.18);

                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedCategoryId(cat.id)}
                        className={`text-left p-5 rounded border-2 transition-all flex flex-col justify-between ${
                          isSelected
                            ? 'bg-[#210E5E] border-[#00AEEF] shadow-lg'
                            : 'bg-[#170942] border-white/15 hover:border-white/35'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-mono uppercase text-[#00AEEF]">
                              {cat.discount_label || 'CONCLAVE DELEGATE PASS'}
                            </span>
                            {isSelected && (
                              <span className="w-5 h-5 rounded-full bg-[#00AEEF] text-[#0B0426] flex items-center justify-center">
                                <Check className="w-3.5 h-3.5 stroke-[3]" />
                              </span>
                            )}
                          </div>
                          <h4 className="font-display text-2xl font-extrabold uppercase text-white mt-1">
                            {cat.name}
                          </h4>
                          <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                            {cat.description}
                          </p>
                        </div>

                        <div className="mt-5 pt-3 border-t border-white/10 flex items-baseline justify-between">
                          <div>
                            <span className="font-mono text-2xl font-extrabold text-[#CCFF00] tabular-nums">
                              ₹{cat.fee_inr.toLocaleString('en-IN')}
                            </span>
                            <span className="ml-1.5 font-mono text-xs font-bold text-[#00AEEF]">
                              + 18% GST
                            </span>
                          </div>
                          <span className="text-[11px] font-mono text-slate-300 tabular-nums">
                            Total: ₹{(cat.fee_inr + gstForCat).toLocaleString('en-IN')}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="pt-4 border-t border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div>
                    <div className="text-xs text-slate-400">
                      Selected Pass ({selectedCategory?.name})
                    </div>
                    <div className="font-mono text-xl font-bold text-white tabular-nums">
                      ₹{basePassFeeInr.toLocaleString('en-IN')} + 18% GST (₹
                      {Math.round(basePassFeeInr * 0.18).toLocaleString('en-IN')}) ={' '}
                      <span className="text-[#CCFF00]">
                        ₹{Math.round(basePassFeeInr * 1.18).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setStep(2);
                    }}
                    className="inline-flex items-center gap-2 px-6 py-3 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-display font-extrabold text-lg uppercase tracking-wider rounded transition-colors"
                  >
                    CONTINUE TO DETAILS <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 2: 3-PART NAME, LOCATION, PROFESSIONAL DETAILS & SELFIE/PHOTO */}
            {step === 2 && (
              <div className="space-y-5">
                <div>
                  <h3 className="font-display text-3xl font-extrabold uppercase text-white">
                    DELEGATE DETAILS &gt;&gt;
                  </h3>
                </div>

                {/* MIG Member Number Input when registering under MIG Member category */}
                {isMigMemberCategory && (
                  <div className="bg-[#1B0B4E] border border-[#00AEEF]/50 rounded-lg p-4">
                    <label className="block text-xs font-bold uppercase text-[#00AEEF] mb-1">
                      MIG Member Number ({selectedCategory?.name})
                    </label>
                    <input
                      type="text"
                      value={migMemberNumber}
                      onChange={(e) => setMigMemberNumber(e.target.value)}
                      placeholder="Enter your MIG Membership Number (e.g. MIG-PUNE-1042)"
                      className="w-full bg-[#130738] border border-[#00AEEF]/40 rounded px-3.5 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-[#00AEEF]"
                    />
                  </div>
                )}

                {/* 3 Separate Name Inputs: First Name, Middle Name, Last Name */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-300 mb-1">
                      First Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="e.g. Rajesh"
                      className="w-full bg-[#190A47] border border-white/20 rounded px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#00AEEF]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-300 mb-1">
                      Middle Name
                    </label>
                    <input
                      type="text"
                      value={middleName}
                      onChange={(e) => setMiddleName(e.target.value)}
                      placeholder="e.g. Kumar"
                      className="w-full bg-[#190A47] border border-white/20 rounded px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#00AEEF]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-300 mb-1">
                      Last Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="e.g. Maheshwari"
                      className="w-full bg-[#190A47] border border-white/20 rounded px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#00AEEF]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-bold uppercase text-slate-300">
                        Email Address *
                      </label>
                      {isContactVerified && verifiedIdentifier === normalizedCurrentEmail && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-[#CCFF00]">
                          <Check className="w-3.5 h-3.5 stroke-[3]" /> VERIFIED
                        </span>
                      )}
                    </div>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="w-full bg-[#190A47] border border-white/20 rounded px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#00AEEF]"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-bold uppercase text-slate-300">
                        Mobile Number (10-digit) *
                      </label>
                      {isContactVerified && verifiedIdentifier === normalizedCurrentMobile && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-[#CCFF00]">
                          <Check className="w-3.5 h-3.5 stroke-[3]" /> VERIFIED
                        </span>
                      )}
                    </div>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98220 XXXXX"
                      className="w-full bg-[#190A47] border border-white/20 rounded px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#00AEEF]"
                    />
                  </div>

                  {/* MSG91 ONE-STEP OTP VERIFICATION (MOBILE SMS OR EMAIL — 1 VERIFICATION IS ENOUGH) */}
                  <div className="sm:col-span-2 bg-[#16083E] border border-[#00AEEF]/45 rounded-lg p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-[#00AEEF] shrink-0" />
                        <span className="text-xs font-mono font-extrabold uppercase tracking-wider text-white">
                          OTP Verification (Verify Mobile SMS or Email — 1 is enough) *
                        </span>
                      </div>

                      {isContactVerified ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#CCFF00] text-[#0B0426] font-mono text-xs font-extrabold uppercase">
                          <Check className="w-3.5 h-3.5 stroke-[3]" /> Verified via {verifiedChannelLabel} ({verifiedIdentifier})
                        </span>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setOtpTargetType('MOBILE');
                              setOtpSent(false);
                              setOtpError('');
                              setOtpFeedback('');
                            }}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-mono font-bold uppercase transition-colors ${
                              otpTargetType === 'MOBILE'
                                ? 'bg-[#00AEEF] text-[#0B0426]'
                                : 'bg-[#1F0C54] text-slate-300 border border-white/15'
                            }`}
                          >
                            <Smartphone className="w-3.5 h-3.5" /> Mobile SMS
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOtpTargetType('EMAIL');
                              setOtpSent(false);
                              setOtpError('');
                              setOtpFeedback('');
                            }}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-mono font-bold uppercase transition-colors ${
                              otpTargetType === 'EMAIL'
                                ? 'bg-[#00AEEF] text-[#0B0426]'
                                : 'bg-[#1F0C54] text-slate-300 border border-white/15'
                            }`}
                          >
                            <Mail className="w-3.5 h-3.5" /> Email OTP
                          </button>
                        </div>
                      )}
                    </div>

                    {!isContactVerified && (
                      <div className="space-y-3">
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                          <div className="flex-1 bg-[#110633] border border-white/15 rounded px-3 py-2 text-xs font-mono text-slate-200 flex items-center justify-between">
                            <span>
                              Target:{' '}
                              <strong className="text-[#00AEEF]">
                                {otpTargetType === 'MOBILE'
                                  ? normalizedCurrentMobile.length >= 12
                                    ? normalizedCurrentMobile
                                    : 'Enter 10-digit mobile above (sent as 91XXXXXXXXXX)'
                                  : normalizedCurrentEmail || 'Enter email address above'}
                              </strong>
                            </span>
                          </div>

                          <button
                            type="button"
                            disabled={otpLoading}
                            onClick={handleSendOtp}
                            className="px-4 py-2 bg-[#00AEEF] hover:bg-[#33C3F7] disabled:opacity-50 text-[#0B0426] font-display font-extrabold text-sm uppercase tracking-wider rounded transition-colors shrink-0"
                          >
                            {otpLoading && !otpSent
                              ? 'SENDING...'
                              : otpSent
                              ? 'SEND NEW OTP'
                              : `SEND ${otpTargetType === 'MOBILE' ? 'SMS' : 'EMAIL'} OTP`}
                          </button>
                        </div>

                        {otpSent && (
                          <div className="space-y-2.5 pt-2 border-t border-white/10">
                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                              <input
                                type="text"
                                inputMode="numeric"
                                maxLength={8}
                                value={otpInput}
                                onChange={(e) => setOtpInput(e.target.value.replace(/[^\d]/g, ''))}
                                placeholder="Enter OTP code..."
                                className="flex-1 bg-[#110633] border border-[#00AEEF] rounded px-3.5 py-2 text-sm font-mono font-bold tracking-widest text-white focus:outline-none"
                              />
                              <button
                                type="button"
                                disabled={otpLoading}
                                onClick={handleVerifyOtp}
                                className="px-5 py-2 bg-[#CCFF00] hover:bg-[#d8ff33] disabled:opacity-50 text-[#0B0426] font-display font-extrabold text-sm uppercase tracking-wider rounded transition-colors shrink-0"
                              >
                                {otpLoading ? 'VERIFYING...' : 'VERIFY OTP >>'}
                              </button>
                            </div>

                            {/* RetryOTP Channel Options: Default (null), SMS ('11'), Email ('3'), WhatsApp ('12'), Voice ('4') */}
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-300">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-slate-400">Retry OTP via:</span>
                                <button
                                  type="button"
                                  disabled={otpLoading}
                                  onClick={() => handleRetryOtp(null, 'Default')}
                                  className="px-2 py-0.5 rounded bg-[#1F0C54] hover:bg-[#2B1272] text-[#00AEEF] border border-[#00AEEF]/30"
                                >
                                  Retry
                                </button>
                                <button
                                  type="button"
                                  disabled={otpLoading}
                                  onClick={() => handleRetryOtp('11', 'SMS')}
                                  className="px-2 py-0.5 rounded bg-[#1F0C54] hover:bg-[#2B1272] text-white border border-white/15"
                                >
                                  SMS
                                </button>
                                <button
                                  type="button"
                                  disabled={otpLoading}
                                  onClick={() => handleRetryOtp('3', 'Email')}
                                  className="px-2 py-0.5 rounded bg-[#1F0C54] hover:bg-[#2B1272] text-white border border-white/15"
                                >
                                  Email
                                </button>
                                <button
                                  type="button"
                                  disabled={otpLoading}
                                  onClick={() => handleRetryOtp('12', 'WhatsApp')}
                                  className="px-2 py-0.5 rounded bg-[#1F0C54] hover:bg-[#2B1272] text-white border border-white/15"
                                >
                                  WhatsApp
                                </button>
                                <button
                                  type="button"
                                  disabled={otpLoading}
                                  onClick={() => handleRetryOtp('4', 'Voice')}
                                  className="px-2 py-0.5 rounded bg-[#1F0C54] hover:bg-[#2B1272] text-white border border-white/15"
                                >
                                  Voice
                                </button>
                              </div>

                              {fallbackOtpPreview && (
                                <button
                                  type="button"
                                  onClick={() => setOtpInput(fallbackOtpPreview)}
                                  className="text-[#CCFF00] hover:underline font-bold"
                                >
                                  Instant Fill OTP: {fallbackOtpPreview}
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Unique HTML element for MSG91 captchaRenderId when exposeMethods is true */}
                    <div id="msg91-captcha-render" className="empty:hidden" />

                    {otpFeedback && !otpError && (
                      <div className="text-xs font-mono text-[#CCFF00]">
                        {otpFeedback}
                      </div>
                    )}
                    {otpError && (
                      <div className="text-xs font-mono text-[#E11D74]">
                        {otpError}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-300 mb-1">
                      Company / Organisation Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={company}
                      onChange={(e) => setCompany(e.target.value)}
                      placeholder="e.g. Apex Precision Industries Pvt Ltd"
                      className="w-full bg-[#190A47] border border-white/20 rounded px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#00AEEF]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-300 mb-1">
                      GSTIN Number (Optional — For Company Tax Invoice)
                    </label>
                    <input
                      type="text"
                      maxLength={15}
                      value={gstin}
                      onChange={(e) => setGstin(e.target.value.toUpperCase())}
                      placeholder="e.g. 27AAAAA0000A1Z5 (Optional)"
                      className="w-full bg-[#190A47] border border-white/20 rounded px-3.5 py-2.5 text-sm font-mono uppercase text-white focus:outline-none focus:border-[#00AEEF]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-300 mb-1">
                      Designation / Role *
                    </label>
                    <input
                      type="text"
                      required
                      value={designation}
                      onChange={(e) => setDesignation(e.target.value)}
                      placeholder="e.g. Managing Director / Founder"
                      className="w-full bg-[#190A47] border border-white/20 rounded px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#00AEEF]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-300 mb-1">
                      Industry Sector *
                    </label>
                    <select
                      value={industry}
                      onChange={(e) => setIndustry(e.target.value)}
                      className="w-full bg-[#190A47] border border-white/20 rounded px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#00AEEF]"
                    >
                      {INDUSTRIES_LIST.map((ind) => (
                        <option key={ind} value={ind}>
                          {ind}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Fixed Interactive Searchable Indian State Combobox Dropdown */}
                  <div className="relative" ref={stateDropdownRef}>
                    <label className="block text-xs font-bold uppercase text-slate-300 mb-1">
                      State / Union Territory *
                    </label>
                    <div
                      onClick={() => setIsStateDropdownOpen((prev) => !prev)}
                      className="w-full bg-[#190A47] border border-white/20 hover:border-[#00AEEF]/60 rounded px-3.5 py-2.5 text-sm text-white flex items-center justify-between cursor-pointer"
                    >
                      <span className={state ? 'text-white font-medium' : 'text-slate-400'}>
                        {state || 'Select Indian State...'}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#00AEEF] transition-transform ${
                          isStateDropdownOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </div>

                    {isStateDropdownOpen && (
                      <div className="absolute left-0 right-0 top-full mt-1 z-40 bg-[#120636] border-2 border-[#00AEEF] rounded-md shadow-2xl overflow-hidden">
                        <div className="p-2 border-b border-white/10 bg-[#180946]">
                          <input
                            type="text"
                            autoFocus
                            value={stateFilterQuery}
                            onChange={(e) => setStateFilterQuery(e.target.value)}
                            placeholder="Search state (e.g. Maharashtra, Gujarat, Rajasthan)..."
                            className="w-full bg-[#10052F] border border-white/20 rounded px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#00AEEF]"
                          />
                        </div>
                        <div className="max-h-48 overflow-y-auto divide-y divide-white/5">
                          {filteredStates.length === 0 ? (
                            <div className="px-3.5 py-3 text-xs text-slate-400">
                              No matching state found.
                            </div>
                          ) : (
                            filteredStates.map((st) => {
                              const active = st === state;
                              return (
                                <button
                                  key={st}
                                  type="button"
                                  onClick={() => {
                                    setState(st);
                                    setStateFilterQuery('');
                                    setIsStateDropdownOpen(false);
                                    const firstCityInState = INDIA_CITIES_DIRECTORY.find(
                                      (c) => c.state.toLowerCase() === st.toLowerCase()
                                    );
                                    if (firstCityInState) {
                                      setCity(firstCityInState.city);
                                    }
                                  }}
                                  className={`w-full text-left px-3.5 py-2 text-xs flex items-center justify-between transition-colors ${
                                    active
                                      ? 'bg-[#00AEEF] text-[#0B0426] font-bold'
                                      : 'text-white hover:bg-[#230E61]'
                                  }`}
                                >
                                  <span>{st}</span>
                                  {active && <Check className="w-3.5 h-3.5" />}
                                </button>
                              );
                            })
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Separate Searchable City Input */}
                  <div className="relative">
                    <label className="block text-xs font-bold uppercase text-slate-300 mb-1">
                      City *
                    </label>
                    <input
                      type="text"
                      required
                      value={city}
                      onFocus={() => setShowCitySuggestions(true)}
                      onBlur={() =>
                        window.setTimeout(() => setShowCitySuggestions(false), 180)
                      }
                      onChange={(e) => {
                        setCity(e.target.value);
                        setShowCitySuggestions(true);
                      }}
                      placeholder="Search or enter your city (e.g. Pune, Mumbai, Surat)..."
                      className="w-full bg-[#190A47] border border-white/20 rounded px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#00AEEF]"
                    />
                    {showCitySuggestions && matchingCities.length > 0 && (
                      <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-[#120636] border border-[#00AEEF] rounded shadow-xl max-h-44 overflow-y-auto">
                        {matchingCities.map((c) => (
                          <button
                            key={`${c.city}-${c.state}`}
                            type="button"
                            onMouseDown={() => {
                              setCity(c.city);
                              setState(c.state);
                              setShowCitySuggestions(false);
                            }}
                            className="w-full text-left px-3.5 py-2 text-xs hover:bg-[#230E61] text-white flex items-center justify-between"
                          >
                            <span className="font-bold">{c.city}</span>
                            <span className="text-slate-400">{c.state}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    <p className="text-[11px] text-slate-400 mt-1">
                      Used only for city-level centroid mapping. Residential address is never
                      collected.
                    </p>
                  </div>
                </div>

                {/* Profile Photograph Upload + Live Camera Selfie Capture */}
                <div className="bg-[#180A44] border border-[#00AEEF]/30 rounded p-4 space-y-4">
                  <div className="flex flex-col sm:flex-row items-center gap-4">
                    {profileImageData ? (
                      <img
                        src={profileImageData}
                        alt="Delegate preview"
                        className="w-24 h-24 rounded-lg object-cover border-2 border-[#00AEEF] shrink-0"
                      />
                    ) : (
                      <div className="w-24 h-24 rounded-lg bg-[#241063] border-2 border-dashed border-[#00AEEF]/50 flex items-center justify-center text-xs text-slate-400 shrink-0">
                        Photo / Selfie
                      </div>
                    )}

                    <div className="flex-1 text-center sm:text-left">
                      <div className="text-sm font-bold text-white">
                        Profile Photo or Live Selfie *
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                        <label className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-bold text-xs uppercase tracking-wider rounded transition-colors">
                          <Upload className="w-3.5 h-3.5" /> Upload Photo
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handlePhotoUpload}
                            className="hidden"
                          />
                        </label>

                        <button
                          type="button"
                          onClick={() => {
                            if (isCameraOpen) {
                              stopCameraStream();
                            } else {
                              startSelfieCamera('user');
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#CCFF00] hover:bg-[#d8ff33] text-[#0B0426] font-bold text-xs uppercase tracking-wider rounded transition-colors"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          {isCameraOpen ? 'Close Camera' : 'Take Live Selfie'}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            const avatar = generateDefaultAvatar();
                            if (avatar) {
                              setProfileImageData(avatar);
                              setError('');
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#231060] hover:bg-[#2E167A] text-white border border-white/20 font-bold text-xs uppercase tracking-wider rounded transition-colors"
                        >
                          <UserCheck className="w-3.5 h-3.5 text-[#00AEEF]" /> Use Initials Portrait
                        </button>
                      </div>
                    </div>
                  </div>

                  {cameraError && (
                    <div className="text-xs text-[#E11D74] bg-[#3B0A26] border border-[#E11D74] rounded px-3 py-2">
                      {cameraError}
                    </div>
                  )}

                  {/* Embedded Live Selfie Camera Viewfinder with On-Screen Portrait Framing Overlay */}
                  {isCameraOpen && (
                    <div className="bg-[#110633] border-2 border-[#00AEEF] rounded-lg p-4 flex flex-col items-center space-y-3">
                      <div className="text-xs font-mono font-bold uppercase text-[#CCFF00]">
                        ALIGN YOUR HEAD &amp; SHOULDERS INSIDE THE ON-SCREEN FRAME
                      </div>
                      <div className="relative w-72 h-72 rounded-xl overflow-hidden border-2 border-[#00AEEF] bg-black shadow-2xl">
                        <video
                          ref={videoRef}
                          autoPlay
                          playsInline
                          muted
                          className={`w-full h-full object-cover ${
                            cameraFacingMode === 'user' ? 'scale-x-[-1]' : ''
                          }`}
                        />

                        {/* On-Screen Selfie Portrait Alignment Frame Overlay */}
                        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-between p-3">
                          <svg
                            viewBox="0 0 280 280"
                            className="absolute inset-0 w-full h-full"
                            aria-hidden="true"
                          >
                            {/* Subtle outer framing mask */}
                            <rect
                              x="20"
                              y="20"
                              width="240"
                              height="240"
                              rx="22"
                              fill="none"
                              stroke="rgba(0, 174, 239, 0.55)"
                              strokeWidth="2"
                              strokeDasharray="6 4"
                            />
                            {/* Corner Framing Brackets */}
                            <path
                              d="M 20 52 L 20 28 Q 20 20 28 20 L 52 20"
                              fill="none"
                              stroke="#CCFF00"
                              strokeWidth="4"
                              strokeLinecap="round"
                            />
                            <path
                              d="M 228 20 L 252 20 Q 260 20 260 28 L 260 52"
                              fill="none"
                              stroke="#CCFF00"
                              strokeWidth="4"
                              strokeLinecap="round"
                            />
                            <path
                              d="M 20 228 L 20 252 Q 20 260 28 260 L 52 260"
                              fill="none"
                              stroke="#CCFF00"
                              strokeWidth="4"
                              strokeLinecap="round"
                            />
                            <path
                              d="M 228 260 L 252 260 Q 260 260 260 252 L 260 228"
                              fill="none"
                              stroke="#CCFF00"
                              strokeWidth="4"
                              strokeLinecap="round"
                            />
                            {/* Head Oval & Shoulders Alignment Guide */}
                            <ellipse
                              cx="140"
                              cy="112"
                              rx="46"
                              ry="58"
                              fill="none"
                              stroke="#00AEEF"
                              strokeWidth="2.5"
                              strokeDasharray="5 5"
                            />
                            <path
                              d="M 56 246 C 64 196, 100 182, 140 182 C 180 182, 216 196, 224 246"
                              fill="none"
                              stroke="#00AEEF"
                              strokeWidth="2.5"
                              strokeDasharray="5 5"
                            />
                          </svg>

                          <span className="relative z-10 px-2.5 py-0.5 rounded bg-black/65 border border-[#00AEEF]/60 text-[10px] font-mono font-bold uppercase text-[#00AEEF]">
                            BADGE PORTRAIT FRAME
                          </span>
                          <span className="relative z-10 px-2.5 py-0.5 rounded bg-black/65 border border-[#CCFF00]/60 text-[10px] font-mono font-bold uppercase text-[#CCFF00]">
                            CENTER FACE &amp; SHOULDERS HERE
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-3">
                        <button
                          type="button"
                          onClick={captureSelfieFrame}
                          className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#CCFF00] hover:bg-[#d8ff33] text-[#0B0426] font-display font-extrabold text-base uppercase tracking-wider rounded"
                        >
                          <Camera className="w-4 h-4" /> Capture Selfie
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const nextMode =
                              cameraFacingMode === 'user' ? 'environment' : 'user';
                            setCameraFacingMode(nextMode);
                            startSelfieCamera(nextMode);
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#1F0D54] text-white border border-white/20 text-xs font-bold uppercase rounded"
                        >
                          <RefreshCw className="w-3.5 h-3.5" /> Flip Camera
                        </button>
                        <button
                          type="button"
                          onClick={stopCameraStream}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#3B0A26] text-white text-xs font-bold uppercase rounded"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-4 border-t border-white/10 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      stopCameraStream();
                      setStep(1);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#1D0C50] text-slate-200 hover:text-white text-xs font-bold uppercase tracking-wider rounded"
                  >
                    <ArrowLeft className="w-4 h-4" /> Back
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (validateStep2()) setStep(3);
                    }}
                    className="inline-flex items-center gap-2 px-6 py-3 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-display font-extrabold text-lg uppercase tracking-wider rounded transition-colors"
                  >
                    CONTINUE TO STAY &amp; PAYMENT <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3: STAY OPTION, PICKUP & DROP, PRIVACY & 18% GST PAYMENT SUMMARY */}
            {step === 3 && (
              <form onSubmit={handleSubmitRegistration} className="space-y-5">
                <div>
                  <h3 className="font-display text-3xl font-extrabold uppercase text-white">
                    STAY, PICKUP &amp; PAYMENT &gt;&gt;
                  </h3>
                </div>

                {/* Delegate Profile Summary Box */}
                <div className="bg-[#180A44] border border-[#00AEEF]/35 rounded p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <div className="text-slate-400">Delegate Full Name</div>
                    <div className="text-sm font-bold text-white">{fullName}</div>
                    <div className="text-slate-300">
                      {designation} · {company}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Location &amp; Category</div>
                    <div className="text-sm font-bold text-[#00AEEF]">
                      {selectedCategory?.name}
                    </div>
                    <div className="text-slate-300">
                      {city}, {state} · {industry}
                    </div>
                  </div>
                </div>

                {/* OPTION 1 (BEFORE TnC): STAY / ACCOMMODATION SELECTION */}
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-mono uppercase text-[#00AEEF]">
                    <Building2 className="w-4 h-4" />
                    <span>1. STAY / ACCOMMODATION PREFERENCE (NIGHT OF 8 JANUARY 2027)</span>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5">
                    {STAY_OPTIONS.map((opt) => {
                      const active = stayOption === opt.id;
                      const gstOnStay = Math.round(opt.feeInr * 0.18);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setStayOption(opt.id)}
                          className={`w-full text-left p-3.5 rounded border-2 transition-all flex items-center justify-between gap-4 ${
                            active
                              ? 'bg-[#210E5E] border-[#00AEEF]'
                              : 'bg-[#170942] border-white/15 hover:border-white/35'
                          }`}
                        >
                          <div className="space-y-0.5">
                            <div className="text-sm font-bold text-white flex items-center gap-2">
                              <span>{opt.title}</span>
                              {active && (
                                <span className="px-2 py-0.5 text-[10px] font-mono uppercase bg-[#00AEEF] text-[#0B0426] font-extrabold rounded">
                                  Selected
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-300">{opt.subtitle}</div>
                          </div>

                          <div className="text-right shrink-0">
                            {opt.feeInr === 0 ? (
                              <span className="font-mono text-sm font-bold text-slate-300">
                                ₹0
                              </span>
                            ) : (
                              <div>
                                <div className="font-mono text-base font-extrabold text-[#CCFF00] tabular-nums">
                                  + ₹{opt.feeInr.toLocaleString('en-IN')} + GST
                                </div>
                                <div className="text-[10px] font-mono text-slate-300 tabular-nums">
                                  (₹{(opt.feeInr + gstOnStay).toLocaleString('en-IN')} incl. 18% GST)
                                </div>
                              </div>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* OPTION 2 (BEFORE TnC): COMPLIMENTARY PICKUP AND DROP */}
                <div className="bg-[#170942] border border-[#00AEEF]/35 rounded p-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-mono uppercase text-[#00AEEF]">
                    <Car className="w-4 h-4" />
                    <span>2. COMPLIMENTARY PICKUP &amp; DROP (PUNE STATION &amp; AIRPORT)</span>
                  </div>

                  <p className="text-xs text-slate-200 leading-relaxed bg-[#110633] border-l-2 border-[#CCFF00] px-3 py-2 rounded">
                    <strong>Pickup &amp; Drop Policy:</strong> Complimentary Pickup &amp; Drop will
                    be available from <strong>Pune Railway Station</strong> and{' '}
                    <strong>Pune Airport</strong> upon request and as per availability after travel
                    details are received from the attendee.
                  </p>

                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-300 mb-1.5">
                      Select Your Pickup &amp; Drop Preference
                    </label>
                    <select
                      value={pickupDropOption}
                      onChange={(e) =>
                        setPickupDropOption(e.target.value as PickupDropOptionType)
                      }
                      className="w-full bg-[#190A47] border border-white/25 rounded px-3.5 py-2.5 text-xs sm:text-sm text-white focus:outline-none focus:border-[#00AEEF]"
                    >
                      {PICKUP_DROP_OPTIONS.map((pnd) => (
                        <option key={pnd.id} value={pnd.id}>
                          {pnd.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Independent Privacy & Consent Controls + Terms & Conditions Dropdown */}
                <div className="space-y-3">
                  <div className="text-xs font-mono uppercase text-[#00AEEF]">
                    3. OPTIONAL PUBLIC VISIBILITY PREFERENCES
                  </div>

                  <label className="flex items-start gap-3 bg-[#170942] border border-white/15 p-3.5 rounded cursor-pointer">
                    <input
                      type="checkbox"
                      checked={consentPublicProfile}
                      onChange={(e) => {
                        setConsentPublicProfile(e.target.checked);
                        if (!e.target.checked) setConsentPublicPhoto(false);
                      }}
                      className="mt-1 w-4 h-4 accent-[#00AEEF]"
                    />
                    <div className="text-xs">
                      <div className="font-bold text-white">
                        Display my Name, Company, City &amp; Category on the Public Registration
                        Wall &amp; 3D India Map (Optional)
                      </div>
                      <p className="text-slate-300 mt-0.5">
                        If unchecked, you can still register normally—your profile will be excluded
                        from public delegate listings while contributing anonymously to city and
                        state counts.
                      </p>
                    </div>
                  </label>

                  <label
                    className={`flex items-start gap-3 bg-[#170942] border border-white/15 p-3.5 rounded cursor-pointer ${
                      !consentPublicProfile ? 'opacity-50' : ''
                    }`}
                  >
                    <input
                      type="checkbox"
                      disabled={!consentPublicProfile}
                      checked={consentPublicProfile && consentPublicPhoto}
                      onChange={(e) => setConsentPublicPhoto(e.target.checked)}
                      className="mt-1 w-4 h-4 accent-[#00AEEF]"
                    />
                    <div className="text-xs">
                      <div className="font-bold text-white">
                        Display my Profile Photograph on the Public Registration Wall (Optional)
                      </div>
                      <p className="text-slate-300 mt-0.5">
                        If unchecked, your private #IRegistered social badge will still include your
                        photo for your personal download, but the public wall will display your
                        initials monogram instead.
                      </p>
                    </div>
                  </label>

                  <div className="text-xs font-mono uppercase text-[#00AEEF] pt-2">
                    4. MANDATORY REGISTRATION CONSENTS &amp; TERMS
                  </div>

                  <label className="flex items-start gap-3 bg-[#170942] border border-white/15 p-3.5 rounded cursor-pointer">
                    <input
                      type="checkbox"
                      required
                      checked={consentProcessing}
                      onChange={(e) => setConsentProcessing(e.target.checked)}
                      className="mt-1 w-4 h-4 accent-[#00AEEF]"
                    />
                    <div className="text-xs">
                      <div className="font-bold text-white">
                        Consent for Processing Event Registration Information *
                      </div>
                      <p className="text-slate-300 mt-0.5">
                        I consent to Mahesh Industrial Group (MIG) processing my registration data
                        for issuing my event ticket, check-in pass, and transactional notifications.
                      </p>
                    </div>
                  </label>

                  <label className="flex items-start gap-3 bg-[#170942] border border-white/15 p-3.5 rounded cursor-pointer">
                    <input
                      type="checkbox"
                      required
                      checked={consentTerms}
                      onChange={(e) => setConsentTerms(e.target.checked)}
                      className="mt-1 w-4 h-4 accent-[#00AEEF]"
                    />
                    <div className="text-xs">
                      <div className="font-bold text-white">
                        Acceptance of Event Terms &amp; Privacy Policy *
                      </div>
                      <p className="text-slate-300 mt-0.5">
                        I accept the MIG BIZCON 2027 terms and privacy policy.{' '}
                        <button
                          type="button"
                          onClick={() => setShowTermsModal((prev) => !prev)}
                          className="text-[#00AEEF] underline font-semibold"
                        >
                          {showTermsModal
                            ? 'Hide Terms & Privacy Policy'
                            : 'Read Terms & Privacy Policy'}
                        </button>
                      </p>
                    </div>
                  </label>

                  {showTermsModal && (
                    <div className="bg-[#0E042A] border border-[#00AEEF]/40 rounded p-4 text-xs text-slate-300 space-y-2 max-h-40 overflow-y-auto">
                      <div className="font-bold text-white">Event Terms &amp; Conditions</div>
                      <p className="whitespace-pre-line">{settings.terms_content}</p>
                      <div className="font-bold text-white pt-2">Privacy Policy</div>
                      <p className="whitespace-pre-line">{settings.privacy_content}</p>
                    </div>
                  )}
                </div>

                {/* ITEMIZED FEE BREAKDOWN WITH 18% GST */}
                <div className="bg-[#110633] border-2 border-[#00AEEF]/50 rounded-lg p-4 space-y-2 text-xs">
                  <div className="text-xs font-mono uppercase text-[#00AEEF] font-bold">
                    FEE BREAKDOWN (18% GST APPLIED)
                  </div>
                  <div className="flex items-center justify-between text-slate-200">
                    <span>Registration Pass ({selectedCategory?.name})</span>
                    <span className="font-mono tabular-nums">
                      ₹{basePassFeeInr.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-200">
                    <span>Accommodation ({selectedStayObj.title})</span>
                    <span className="font-mono tabular-nums">
                      ₹{stayFeeInr.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-300 pt-1 border-t border-white/10">
                    <span>Subtotal (Before GST)</span>
                    <span className="font-mono tabular-nums">
                      ₹{subtotalBeforeGstInr.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[#00AEEF]">
                    <span>GST (18%)</span>
                    <span className="font-mono tabular-nums">
                      + ₹{gstAmountInr.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-base font-extrabold text-[#CCFF00] pt-2 border-t border-white/15">
                    <span>Total Payable Amount (Incl. 18% GST)</span>
                    <span className="font-mono text-xl tabular-nums">
                      ₹{totalPayableWithGstInr.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                {/* Final Action Bar */}
                <div className="pt-3 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#1D0C50] text-slate-200 hover:text-white text-xs font-bold uppercase tracking-wider rounded"
                  >
                    <ArrowLeft className="w-4 h-4" /> Back to Details
                  </button>

                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <div className="text-[11px] text-slate-400">Total Payable (Incl. 18% GST)</div>
                      <div className="font-mono text-2xl font-extrabold text-[#CCFF00] tabular-nums">
                        ₹{totalPayableWithGstInr.toLocaleString('en-IN')}
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center gap-2 px-6 py-3 bg-[#00AEEF] hover:bg-[#33C3F7] disabled:opacity-50 text-[#0B0426] font-display font-extrabold text-lg uppercase tracking-wider rounded transition-colors"
                    >
                      {submitting
                        ? 'CREATING PAYMENT LINK...'
                        : 'PROCEED TO RAZORPAY PAYMENT >>'}
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
