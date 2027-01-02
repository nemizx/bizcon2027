import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
  AttendeeTicketPayload,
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
import { notifyHelpWidgetError } from './HelpMeWidget';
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
} from 'lucide-react';

interface RegistrationWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: EventSettings;
  categories: RegistrationCategory[];
  initialCategoryId?: string;
  onRegistrationCreated: (opaqueToken: string) => void;
  editPendingTicket?: AttendeeTicketPayload | null;
  onPendingUpdated?: (opaqueToken: string) => void;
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
    title: 'Option 1: FLAME University Campus Stay (Dual Occupancy)',
    subtitle: 'Dual occupancy stay on the night of 8 January 2027 at FLAME University campus (₹2,000 + 18% GST).',
    feeInr: 2000,
  },
  {
    id: 'OXFORD_GOLF_CLUB',
    title: 'Option 2: Oxford Golf Club / Resort Stay (Dual Occupancy)',
    subtitle: 'Dual occupancy stay on the night of 8 January 2027 at Oxford Golf Club / Resort (₹5,000 + 18% GST).',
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
  editPendingTicket,
  onPendingUpdated,
}) => {
  const activeCategories = useMemo(
    () => categories.filter((c) => c.active),
    [categories]
  );

  const [step, setStep] = useState<2 | 3>(2);
  const overlayRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [isMigMember, setIsMigMember] = useState<boolean>(false);
  const [migMemberNumber, setMigMemberNumber] = useState<string>('');
  const [migMemberVerifying, setMigMemberVerifying] = useState<boolean>(false);
  const [migMemberVerifyStatus, setMigMemberVerifyStatus] = useState<{
    valid: boolean;
    message?: string;
    memberName?: string;
  } | null>(null);
  const [interestedNationalMembership, setInterestedNationalMembership] = useState<boolean>(false);
  const [interestedBusinessExpo, setInterestedBusinessExpo] = useState<boolean>(false);

  const [referralCode, setReferralCode] = useState<string>('');
  const [attendanceDay, setAttendanceDay] = useState<'' | 'DAY_1' | 'DAY_2'>('');
  const [referralVerifying, setReferralVerifying] = useState<boolean>(false);
  const [referralVerifyStatus, setReferralVerifyStatus] = useState<{
    valid: boolean;
    message?: string;
    memberName?: string;
    remainingUses?: number;
    discountedFeeInr?: number;
  } | null>(null);

  const [openVisibilityAccordion, setOpenVisibilityAccordion] = useState<boolean>(false);
  const [openConsentsAccordion, setOpenConsentsAccordion] = useState<boolean>(false);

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

  // Pre-fill all fields when cycling back through registration for an unpaid ticket
  useEffect(() => {
    if (!isOpen || !editPendingTicket) return;
    setStep(2);
    setError('');
    const nameParts = String(editPendingTicket.full_name || '').trim().split(/\s+/).filter(Boolean);
    setFirstName(editPendingTicket.first_name || nameParts[0] || '');
    setMiddleName(
      editPendingTicket.middle_name ||
        (nameParts.length > 2 ? nameParts.slice(1, -1).join(' ') : '')
    );
    setLastName(
      editPendingTicket.last_name ||
        (nameParts.length > 1 ? nameParts[nameParts.length - 1] : '')
    );
    setEmail(editPendingTicket.email || '');
    setPhone(normalizeIndianPhoneInput(editPendingTicket.phone || ''));
    setCompany(editPendingTicket.company || '');
    setDesignation(editPendingTicket.designation || '');
    setIndustry(editPendingTicket.industry || INDUSTRIES_LIST[0]);
    setState(editPendingTicket.state || 'Maharashtra');
    setCity(editPendingTicket.city || 'Pune');
    setProfileImageData(editPendingTicket.profile_image_data || '');
    setIsMigMember(Boolean(editPendingTicket.is_mig_member));
    setMigMemberNumber(editPendingTicket.mig_member_number || '');
    setReferralCode(editPendingTicket.referral_code || '');
    setAttendanceDay(
      editPendingTicket.category_id === 'cat_delegate_day1'
        ? 'DAY_1'
        : editPendingTicket.category_id === 'cat_delegate_day2'
        ? 'DAY_2'
        : ''
    );
    setInterestedNationalMembership(Boolean(editPendingTicket.interested_mig_national_membership));
    setInterestedBusinessExpo(Boolean(editPendingTicket.interested_business_expo));
    setStayOption(editPendingTicket.stay_option || 'NONE');
    setPickupDropOption(editPendingTicket.pickup_drop_option || 'PUNE_AIRPORT');
    setConsentPublicProfile(
      editPendingTicket.consent_public_profile !== undefined
        ? Boolean(editPendingTicket.consent_public_profile)
        : true
    );
    setConsentPublicPhoto(
      editPendingTicket.consent_public_photo !== undefined
        ? Boolean(editPendingTicket.consent_public_photo)
        : true
    );
    setConsentProcessing(true);
    setConsentTerms(true);
  }, [isOpen, editPendingTicket]);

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

  useEffect(() => {
    if (!isOpen) return;
    const onPop = () => {
      if (window.location.hash === '#register/step-3') {
        setStep(3);
      } else if (window.location.hash.startsWith('#register')) {
        setStep(2);
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [isOpen]);

  // Scroll modal body & backdrop to top on step transitions or validation errors (especially on mobile)
  useEffect(() => {
    if (!isOpen) return;
    requestAnimationFrame(() => {
      bodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      overlayRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }, [isOpen, step]);

  useEffect(() => {
    if (!isOpen || !error) return;
    notifyHelpWidgetError(error);
    requestAnimationFrame(() => {
      bodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }, [isOpen, error]);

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

  // Instant debounced verification for MIG Member Number
  useEffect(() => {
    if (!isMigMember) {
      setMigMemberVerifyStatus(null);
      setMigMemberVerifying(false);
      return;
    }
    const code = migMemberNumber.trim();
    if (!code) {
      setMigMemberVerifyStatus(null);
      setMigMemberVerifying(false);
      return;
    }
    let active = true;
    setMigMemberVerifying(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/public/verify-mig-member?code=${encodeURIComponent(code)}&mode=member`
        );
        const data = await res.json();
        if (active) {
          setMigMemberVerifyStatus(data);
        }
      } catch {
        if (active) {
          setMigMemberVerifyStatus({
            valid: false,
            message: 'Unable to verify membership number right now.',
          });
        }
      } finally {
        if (active) setMigMemberVerifying(false);
      }
    }, 320);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [isMigMember, migMemberNumber]);

  // Instant debounced verification for Referral MIG Membership Number
  useEffect(() => {
    if (isMigMember) {
      setReferralVerifyStatus(null);
      setReferralVerifying(false);
      return;
    }
    const code = referralCode.trim();
    if (!code) {
      setReferralVerifyStatus(null);
      setReferralVerifying(false);
      return;
    }
    let active = true;
    setReferralVerifying(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/public/verify-mig-member?code=${encodeURIComponent(code)}&mode=referral`
        );
        const data = await res.json();
        if (active) {
          setReferralVerifyStatus(data);
        }
      } catch {
        if (active) {
          setReferralVerifyStatus({
            valid: false,
            message: 'Unable to verify referral code right now.',
          });
        }
      } finally {
        if (active) setReferralVerifying(false);
      }
    }, 320);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [isMigMember, referralCode]);

  const hasDiscountedPass =
    (isMigMember && Boolean(migMemberVerifyStatus?.valid)) ||
    (!isMigMember && Boolean(referralVerifyStatus?.valid));

  const isOneDayReferral = !isMigMember && referralCode.trim().toUpperCase() === 'MUM-ONEDAY';

  const basePassFeeInr =
    isMigMember && migMemberVerifyStatus?.valid
      ? 3000
      : !isMigMember && referralVerifyStatus?.valid
      ? Number(referralVerifyStatus.discountedFeeInr ?? 3000)
      : 6000;
  const resolvedCategoryName = isMigMember
    ? 'MIG Member'
    : isOneDayReferral && attendanceDay === 'DAY_1'
    ? 'Delegate Day 1'
    : isOneDayReferral && attendanceDay === 'DAY_2'
    ? 'Delegate Day 2'
    : 'Delegate';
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

  const normalizeIndianPhoneInput = (raw: string): string => {
    const digits = raw.replace(/\D/g, '');
    if (digits.length > 10 && digits.startsWith('91')) {
      return digits.slice(2, 12);
    }
    if (digits.length > 10 && digits.startsWith('0')) {
      return digits.slice(1, 11);
    }
    return digits.slice(0, 10);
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
    const cleanedEmail = email.replace(/[\u200B-\u200D\uFEFF\u00A0]/g, '').trim();
    if (!/^[^@]+@[^@]+\.[^@]+$/.test(cleanedEmail)) {
      setError('Please enter a valid email address.');
      return false;
    }
    const digits = normalizeIndianPhoneInput(phone);
    if (digits.length !== 10) {
      setError('Please enter a valid 10-digit mobile number.');
      return false;
    }
    if (!company.trim() || !designation.trim() || !industry.trim()) {
      setError(
        'Please enter your company/organisation name, designation, and industry.'
      );
      return false;
    }
    if (isMigMember && !migMemberVerifyStatus?.valid) {
      setError(
        migMemberVerifyStatus?.message ||
          'Please enter a valid, unused MIG Membership Number or select No.'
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
    if (isOneDayReferral && attendanceDay !== 'DAY_1' && attendanceDay !== 'DAY_2') {
      setError(
        'Please select your Day of Attendance (Day 1: Friday, 8 Jan or Day 2: Saturday, 9 Jan) for MUM-ONEDAY.'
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

    if (!isMigMember && referralCode.trim() && !referralVerifyStatus?.valid) {
      setError(
        referralVerifyStatus?.message ||
          'Please enter a valid Referral MIG Membership Number or clear the field.'
      );
      return false;
    }
    if (isOneDayReferral && attendanceDay !== 'DAY_1' && attendanceDay !== 'DAY_2') {
      setError(
        'Please select your Day of Attendance (Day 1: Friday, 8 Jan or Day 2: Saturday, 9 Jan) for MUM-ONEDAY.'
      );
      return false;
    }

    setSubmitting(true);
    setError('');
    try {
      const endpoint = editPendingTicket
        ? `/api/tickets/${encodeURIComponent(editPendingTicket.opaque_qr_token)}/update-pending`
        : '/api/registrations';
      const res = await fetch(endpoint, {
        method: editPendingTicket ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          first_name: firstName.trim(),
          middle_name: middleName.trim(),
          last_name: lastName.trim(),
          full_name: fullName,
          email: email.trim(),
          phone: normalizeIndianPhoneInput(phone),
          company: company.trim(),
          is_mig_member: isMigMember,
          mig_member_number: isMigMember ? migMemberNumber.trim() : '',
          interested_mig_national_membership: interestedNationalMembership,
          interested_business_expo: interestedBusinessExpo,
          referral_code: !isMigMember && referralVerifyStatus?.valid ? referralCode.trim() : '',
          attendance_day: isOneDayReferral ? attendanceDay : '',
          designation: designation.trim(),
          industry,
          city: city.trim(),
          state: state.trim(),
          stay_option: stayOption,
          pickup_drop_option: pickupDropOption,
          profile_image_data: profileImageData,
          consent_processing: consentProcessing,
          consent_terms: consentTerms,
          consent_public_profile: consentPublicProfile,
          consent_public_photo: consentPublicProfile && consentPublicPhoto,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Unable to submit registration.');
        return;
      }

      if (editPendingTicket && onPendingUpdated) {
        onPendingUpdated(data.opaqueQrToken);
      } else {
        onRegistrationCreated(data.opaqueQrToken);
      }
    } catch (err: any) {
      setError(err?.message || 'Network error while creating registration.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-6 overflow-y-auto"
    >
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
            <MigOfficialCrest size="sm" migLogoUrl={settings.mig_logo_url} className="hidden sm:block" />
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
          <div
            ref={bodyRef}
            className="p-4 pb-16 sm:p-8 sm:pb-8 max-h-[82vh] sm:max-h-[84vh] overflow-y-auto overscroll-contain"
          >
            {/* Step Progress Indicator (2-Step Flow: Profile -> Stay, Pickup & Payment) */}
            <div className="grid grid-cols-2 gap-2 mb-6">
              {[
                { num: 2, title: '1. Delegate Profile' },
                { num: 3, title: '2. Stay, Pickup & Payment' },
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

            {/* STEP 2: 3-PART NAME, LOCATION, PROFESSIONAL DETAILS & SELFIE/PHOTO */}
            {step === 2 && (
              <div className="space-y-5">
                <div>
                  <h3 className="font-display text-3xl font-extrabold uppercase text-white">
                    DELEGATE DETAILS &gt;&gt;
                  </h3>
                </div>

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
                    <label className="block text-xs font-bold uppercase text-slate-300 mb-1">
                      Email Address *
                    </label>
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
                    <label className="block text-xs font-bold uppercase text-slate-300 mb-1">
                      Mobile Number (10-digit) *
                    </label>
                    <div className="flex items-stretch bg-[#190A47] border border-white/20 rounded focus-within:border-[#00AEEF] overflow-hidden">
                      <span className="px-3 py-2.5 bg-[#120636] border-r border-white/20 text-sm font-mono font-bold text-[#00AEEF] select-none flex items-center">
                        +91
                      </span>
                      <input
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        required
                        value={phone}
                        onChange={(e) => setPhone(normalizeIndianPhoneInput(e.target.value))}
                        placeholder="9822012345"
                        className="w-full bg-transparent px-3.5 py-2.5 text-sm text-white font-mono focus:outline-none"
                      />
                    </div>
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

                {/* MIG Membership & National Membership Interest Questions (Y/N) */}
                <div className="bg-[#15083B] border border-[#00AEEF]/35 rounded-lg p-4 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <label className="text-xs font-bold uppercase text-white">
                      Are you an MIG Member?
                    </label>
                    <div className="inline-flex bg-[#0E052A] p-0.5 rounded border border-white/15 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setIsMigMember(false);
                          setMigMemberNumber('');
                          setMigMemberVerifyStatus(null);
                        }}
                        className={`px-4 py-1.5 rounded text-xs font-bold uppercase cursor-pointer ${
                          !isMigMember ? 'bg-[#00AEEF] text-[#0B0426]' : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        No
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsMigMember(true);
                          setReferralCode('');
                          setReferralVerifyStatus(null);
                        }}
                        className={`px-4 py-1.5 rounded text-xs font-bold uppercase cursor-pointer ${
                          isMigMember ? 'bg-[#CCFF00] text-[#0B0426]' : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        Yes
                      </button>
                    </div>
                  </div>

                  {isMigMember && (
                    <div className="pt-2 border-t border-white/10 space-y-2">
                      <label className="block text-xs font-bold uppercase text-[#00AEEF]">
                        Enter MIG Membership Number *
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          value={migMemberNumber}
                          onChange={(e) => setMigMemberNumber(e.target.value)}
                          placeholder="e.g. MIG-1042"
                          className="w-full bg-[#190A47] border border-[#00AEEF]/50 rounded px-3.5 py-2.5 pr-10 text-sm font-mono text-white focus:outline-none focus:border-[#00AEEF]"
                        />
                        {migMemberVerifying && (
                          <RefreshCw className="w-4 h-4 text-[#00AEEF] animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
                        )}
                      </div>
                      {migMemberVerifyStatus && !migMemberVerifying && (
                        <div
                          className={`text-xs font-semibold flex items-center gap-1.5 ${
                            migMemberVerifyStatus.valid ? 'text-[#22C55E]' : 'text-[#FDA4AF]'
                          }`}
                        >
                          {migMemberVerifyStatus.valid ? (
                            <>
                              <Check className="w-4 h-4 shrink-0" />
                              <span>
                                Verified: {migMemberVerifyStatus.memberName || migMemberNumber} — Pass fee updated to ₹3,000 + 18% GST
                              </span>
                            </>
                          ) : (
                            <>
                              <AlertCircle className="w-4 h-4 shrink-0" />
                              <span>{migMemberVerifyStatus.message}</span>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="pt-3 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <label className="text-xs font-bold uppercase text-white">
                      Are you interested in registering for an MIG National Membership?
                    </label>
                    <div className="inline-flex bg-[#0E052A] p-0.5 rounded border border-white/15 shrink-0">
                      <button
                        type="button"
                        onClick={() => setInterestedNationalMembership(false)}
                        className={`px-4 py-1.5 rounded text-xs font-bold uppercase cursor-pointer ${
                          !interestedNationalMembership
                            ? 'bg-[#00AEEF] text-[#0B0426]'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        No
                      </button>
                      <button
                        type="button"
                        onClick={() => setInterestedNationalMembership(true)}
                        className={`px-4 py-1.5 rounded text-xs font-bold uppercase cursor-pointer ${
                          interestedNationalMembership
                            ? 'bg-[#CCFF00] text-[#0B0426]'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        Yes
                      </button>
                    </div>
                  </div>
                  {/* REFERRAL CODE ENTRY (Shifted to Step 2 under MIG Member questions; disabled if MIG Member = Yes) */}
                  <div className="pt-3 border-t border-white/10 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="block text-xs font-bold uppercase text-[#00AEEF]">
                        Referral Code (MIG Member or Organisation Code — Optional)
                      </label>
                      {!isMigMember && referralVerifyStatus?.valid && (
                        <span className="text-[11px] font-mono font-bold text-[#CCFF00]">
                          Pass: ₹{basePassFeeInr.toLocaleString('en-IN')} + 18% GST
                        </span>
                      )}
                    </div>
                    {isMigMember ? (
                      <div className="text-[11px] text-slate-400 bg-[#190A47]/60 border border-white/10 rounded px-3 py-2">
                        Referral code is not applicable when registering with an MIG Membership Number.
                      </div>
                    ) : (
                      <>
                        <div className="relative">
                          <input
                            type="text"
                            value={referralCode}
                            onChange={(e) => setReferralCode(e.target.value)}
                            placeholder="Enter MIG Membership No. or Organisation Referral Code"
                            className="w-full bg-[#190A47] border border-white/25 rounded px-3.5 py-2.5 pr-10 text-sm font-mono text-white focus:outline-none focus:border-[#00AEEF]"
                          />
                          {referralVerifying && (
                            <RefreshCw className="w-4 h-4 text-[#00AEEF] animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
                          )}
                        </div>
                        {referralVerifyStatus && !referralVerifying && (
                          <div
                            className={`text-xs font-semibold flex items-center gap-1.5 ${
                              referralVerifyStatus.valid ? 'text-[#22C55E]' : 'text-[#FDA4AF]'
                            }`}
                          >
                            {referralVerifyStatus.valid ? (
                              <>
                                <Check className="w-4 h-4 shrink-0" />
                                <span>
                                  Referral Verified ({referralVerifyStatus.memberName}) — Pass fee updated to ₹
                                  {Number(referralVerifyStatus.discountedFeeInr ?? 3000).toLocaleString('en-IN')} + 18% GST
                                </span>
                              </>
                            ) : (
                              <>
                                <AlertCircle className="w-4 h-4 shrink-0" />
                                <span>{referralVerifyStatus.message}</span>
                              </>
                            )}
                          </div>
                        )}
                        {isOneDayReferral && (
                          <div className="pt-2 space-y-2">
                            <label className="block text-xs font-bold uppercase text-[#CCFF00]">
                              Select Day of Attendance (Required for MUM-ONEDAY) *
                            </label>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              {[
                                { id: 'DAY_1' as const, label: 'Day 1 — Friday, 8 Jan', cat: 'Delegate Day 1' },
                                { id: 'DAY_2' as const, label: 'Day 2 — Saturday, 9 Jan', cat: 'Delegate Day 2' },
                              ].map((d) => (
                                <button
                                  key={d.id}
                                  type="button"
                                  onClick={() => setAttendanceDay(d.id)}
                                  className={`p-3 rounded border-2 text-left transition-colors cursor-pointer ${
                                    attendanceDay === d.id
                                      ? 'bg-[#210E5E] border-[#CCFF00] text-white'
                                      : 'bg-[#190A47] border-white/20 text-slate-300 hover:border-white/40'
                                  }`}
                                >
                                  <div className="text-xs font-extrabold uppercase">{d.label}</div>
                                  <div className="text-[11px] font-mono text-[#00AEEF] mt-0.5">
                                    Pass Category: {d.cat}
                                  </div>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                  {/* Business Expo Registration (9th Jan 2027 — Free & Approval Based) */}
                  <div className="pt-3 border-t border-white/10 space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <label className="text-xs font-bold uppercase text-white block">
                          Register for Business Expo (9th January 2027)?
                        </label>
                        <p className="text-[11px] text-slate-300 mt-0.5">
                          Free of cost and on an approval basis. Groupings are based on industry (8×8 ft space).
                        </p>
                      </div>
                      <div className="inline-flex bg-[#0E052A] p-0.5 rounded border border-white/15 shrink-0">
                        <button
                          type="button"
                          onClick={() => setInterestedBusinessExpo(false)}
                          className={`px-4 py-1.5 rounded text-xs font-bold uppercase cursor-pointer ${
                            !interestedBusinessExpo
                              ? 'bg-[#00AEEF] text-[#0B0426]'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          No
                        </button>
                        <button
                          type="button"
                          onClick={() => setInterestedBusinessExpo(true)}
                          className={`px-4 py-1.5 rounded text-xs font-bold uppercase cursor-pointer ${
                            interestedBusinessExpo
                              ? 'bg-[#CCFF00] text-[#0B0426]'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          Yes
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bottom Center Price Display + Continue */}
                <div className="pt-4 border-t border-white/10 flex flex-col items-center gap-4">
                  <div className="text-center">
                    <div className="text-[11px] font-mono uppercase text-slate-400">
                      {resolvedCategoryName} Pass
                    </div>
                    <div className="mt-1 mb-1.5 text-[10px] leading-snug font-mono uppercase text-center text-slate-400 max-w-xs mx-auto">
                      Thanks to the support from our esteemed sponsors, the investment amount for BiZCON will stay at:
                    </div>
                    <div className="font-mono text-2xl font-extrabold text-white tabular-nums flex items-baseline justify-center gap-2.5">
                      {hasDiscountedPass ? (
                        <>
                          <span className="line-through text-slate-400 text-lg">₹6,000</span>
                          <span className="text-[#CCFF00]">
                            ₹{basePassFeeInr.toLocaleString('en-IN')}
                          </span>
                        </>
                      ) : (
                        <span className="text-[#CCFF00]">₹6,000</span>
                      )}
                      <span className="text-sm font-bold text-[#00AEEF]">+ 18% GST</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (validateStep2()) {
                        setStep(3);
                        window.history.pushState(
                          {},
                          '',
                          `${window.location.pathname}${window.location.search}#register/step-3`
                        );
                      }
                    }}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-3 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-display font-extrabold text-lg uppercase tracking-wider rounded transition-colors cursor-pointer"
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
                      {resolvedCategoryName}
                    </div>
                    <div className="text-slate-300">
                      {city}, {state} · {industry}
                    </div>
                  </div>
                </div>

                {isOneDayReferral && (
                  <div className="bg-[#180A44] border-2 border-[#CCFF00]/60 rounded p-4 space-y-2.5">
                    <div className="text-xs font-mono font-bold uppercase text-[#CCFF00]">
                      MUM-ONEDAY — SELECT DAY OF ATTENDANCE *
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {[
                        { id: 'DAY_1' as const, label: 'Day 1 — Friday, 8 Jan', cat: 'Delegate Day 1' },
                        { id: 'DAY_2' as const, label: 'Day 2 — Saturday, 9 Jan', cat: 'Delegate Day 2' },
                      ].map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => setAttendanceDay(d.id)}
                          className={`p-3 rounded border-2 text-left transition-colors cursor-pointer ${
                            attendanceDay === d.id
                              ? 'bg-[#210E5E] border-[#CCFF00] text-white'
                              : 'bg-[#120636] border-white/20 text-slate-300 hover:border-white/40'
                          }`}
                        >
                          <div className="text-xs font-extrabold uppercase">{d.label}</div>
                          <div className="text-[11px] font-mono text-[#00AEEF] mt-0.5">
                            Pass Category: {d.cat}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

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

                {/* Collapsible Accordion 1: OPTIONAL PUBLIC VISIBILITY PREFERENCES */}
                <div className="bg-[#170942] border border-white/15 rounded overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setOpenVisibilityAccordion((p) => !p)}
                    className="w-full px-4 py-3 flex items-center justify-between text-xs font-mono uppercase text-[#00AEEF] font-bold cursor-pointer"
                  >
                    <span>3. OPTIONAL PUBLIC VISIBILITY PREFERENCES</span>
                    <ChevronDown
                      className={`w-4 h-4 transition-transform ${
                        openVisibilityAccordion ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {openVisibilityAccordion && (
                    <div className="px-4 pb-4 space-y-2.5 border-t border-white/10 pt-3">
                      <label className="flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={consentPublicProfile}
                          onChange={(e) => {
                            setConsentPublicProfile(e.target.checked);
                            if (!e.target.checked) setConsentPublicPhoto(false);
                          }}
                          className="mt-0.5 w-4 h-4 accent-[#00AEEF]"
                        />
                        <span className="text-xs text-white font-semibold">
                          Display my Name, Company, City &amp; Category on the Public Wall &amp; India Map
                        </span>
                      </label>
                      <label
                        className={`flex items-start gap-3 cursor-pointer ${
                          !consentPublicProfile ? 'opacity-50' : ''
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={!consentPublicProfile}
                          checked={consentPublicProfile && consentPublicPhoto}
                          onChange={(e) => setConsentPublicPhoto(e.target.checked)}
                          className="mt-0.5 w-4 h-4 accent-[#00AEEF]"
                        />
                        <span className="text-xs text-white font-semibold">
                          Display my Profile Photograph on the Public Wall
                        </span>
                      </label>
                    </div>
                  )}
                </div>

                {/* Collapsible Accordion 2: MANDATORY REGISTRATION CONSENTS & TERMS */}
                <div className="bg-[#170942] border border-white/15 rounded overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setOpenConsentsAccordion((p) => !p)}
                    className="w-full px-4 py-3 flex items-center justify-between text-xs font-mono uppercase text-[#00AEEF] font-bold cursor-pointer"
                  >
                    <span>4. MANDATORY REGISTRATION CONSENTS &amp; TERMS</span>
                    <ChevronDown
                      className={`w-4 h-4 transition-transform ${
                        openConsentsAccordion ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {openConsentsAccordion && (
                    <div className="px-4 pb-4 space-y-3 border-t border-white/10 pt-3">
                      <label className="flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          required
                          checked={consentProcessing}
                          onChange={(e) => setConsentProcessing(e.target.checked)}
                          className="mt-0.5 w-4 h-4 accent-[#00AEEF]"
                        />
                        <span className="text-xs text-white font-semibold">
                          Consent for Processing Event Registration Information *
                        </span>
                      </label>
                      <label className="flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          required
                          checked={consentTerms}
                          onChange={(e) => setConsentTerms(e.target.checked)}
                          className="mt-0.5 w-4 h-4 accent-[#00AEEF]"
                        />
                        <div className="text-xs text-white font-semibold">
                          Acceptance of Event Terms &amp; Privacy Policy *{' '}
                          <button
                            type="button"
                            onClick={() => setShowTermsModal((prev) => !prev)}
                            className="text-[#00AEEF] underline ml-1"
                          >
                            {showTermsModal ? 'Hide' : 'Read'}
                          </button>
                        </div>
                      </label>
                      {showTermsModal && (
                        <div className="bg-[#0E042A] border border-[#00AEEF]/40 rounded p-3 text-xs text-slate-300 space-y-2 max-h-36 overflow-y-auto">
                          <div className="font-bold text-white">Event Terms &amp; Conditions</div>
                          <p className="whitespace-pre-line">{settings.terms_content}</p>
                          <div className="font-bold text-white pt-1">Privacy Policy</div>
                          <p className="whitespace-pre-line">{settings.privacy_content}</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* ITEMIZED FEE BREAKDOWN WITH 18% GST */}
                <div className="bg-[#110633] border-2 border-[#00AEEF]/50 rounded-lg p-4 space-y-2 text-xs">
                  <div className="text-xs font-mono uppercase text-[#00AEEF] font-bold">
                    FEE BREAKDOWN (18% GST APPLIED)
                  </div>
                  <div className="flex items-center justify-between text-slate-200">
                    <span>Registration Pass ({resolvedCategoryName})</span>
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

                <div className="bg-[#120636] border border-[#00AEEF]/35 rounded-lg px-4 py-2.5 text-xs text-slate-200 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#00AEEF] shrink-0" />
                  <span>
                    You can download a GST invoice in the name of your company immediately after payment or at anytime via My Pass.
                  </span>
                </div>

                {/* Final Action Bar */}
                <div className="pt-3 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => {
                      setStep(2);
                      if (window.location.hash === '#register/step-3') {
                        window.history.back();
                      }
                    }}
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
                        ? 'INITIATING CCAVENUE CHECKOUT...'
                        : 'PROCEED TO CCAVENUE PAYMENT >>'}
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
