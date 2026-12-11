import { useEffect, useState, useRef } from 'react';
import { Loader2 } from 'lucide-react';

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential: string }) => void;
            auto_select?: boolean;
            cancel_on_tap_outside?: boolean;
            ux_mode?: 'popup' | 'redirect';
            use_fedcm_for_prompt?: boolean;
            use_fedcm_for_button?: boolean;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              type?: 'standard' | 'icon';
              theme?: 'outline' | 'filled_blue' | 'filled_black';
              size?: 'large' | 'medium' | 'small';
              text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
              shape?: 'rectangular' | 'pill' | 'circle' | 'square';
              logo_alignment?: 'left' | 'center';
              width?: number;
              locale?: string;
            }
          ) => void;
        };
      };
    };
  }
}

interface GoogleAuthButtonProps {
  onSuccess: (idToken: string) => void | Promise<void>;
  onError: (errorMsg: string) => void;
  label?: string;
  disabled?: boolean;
  variant?: 'dark' | 'light';
}

export default function GoogleAuthButton({
  onSuccess,
  onError,
  label = 'Continue with Google',
  disabled = false,
  variant = 'dark',
}: GoogleAuthButtonProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [slowWait, setSlowWait] = useState(false);
  const [isScriptLoaded, setIsScriptLoaded] = useState(false);
  const [scriptError, setScriptError] = useState(false);
  const gsiContainerRef = useRef<HTMLDivElement>(null);
  const initializedClientIdRef = useRef<string | null>(null);
  const onSuccessRef = useRef(onSuccess);
  const onErrorRef = useRef(onError);
  onSuccessRef.current = onSuccess;
  onErrorRef.current = onError;

  const clientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() ?? '';

  useEffect(() => {
    if (window.google?.accounts?.id) {
      setIsScriptLoaded(true);
      return;
    }

    const existingScript = document.getElementById('google-gsi-client');
    if (existingScript) {
      const handleLoad = () => setIsScriptLoaded(true);
      const handleErr = () => setScriptError(true);
      existingScript.addEventListener('load', handleLoad);
      existingScript.addEventListener('error', handleErr);
      return () => {
        existingScript.removeEventListener('load', handleLoad);
        existingScript.removeEventListener('error', handleErr);
      };
    }

    const script = document.createElement('script');
    script.id = 'google-gsi-client';
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => setIsScriptLoaded(true);
    script.onerror = () => {
      setScriptError(true);
      setIsScriptLoaded(false);
    };
    document.body.appendChild(script);
  }, []);

  useEffect(() => {
    if (!isLoading) {
      setSlowWait(false);
      return;
    }
    const timer = setTimeout(() => setSlowWait(true), 5000);
    return () => clearTimeout(timer);
  }, [isLoading]);

  // Initialize GSI once per clientId so tab/label changes never cancel an active Google sign-in
  useEffect(() => {
    if (!isScriptLoaded || !window.google?.accounts?.id || !clientId) {
      return;
    }
    if (initializedClientIdRef.current === clientId) {
      return;
    }

    try {
      window.google.accounts.id.initialize({
        client_id: clientId,
        ux_mode: 'popup',
        use_fedcm_for_prompt: false,
        use_fedcm_for_button: false,
        callback: async (response) => {
          if (!response.credential) {
            onErrorRef.current('Google did not return a valid credential.');
            setIsLoading(false);
            return;
          }
          setIsLoading(true);
          try {
            await onSuccessRef.current(response.credential);
          } catch (err: unknown) {
            const axiosErr = err as {
              code?: string;
              response?: { data?: { message?: string } };
              request?: unknown;
            };
            const message =
              axiosErr?.response?.data?.message ??
              (axiosErr?.code === 'ECONNABORTED'
                ? 'The server took too long to respond (it may be waking up). Please try again.'
                : !axiosErr?.response && axiosErr?.request
                  ? 'Unable to reach the Nivara server. Please try again.'
                  : 'Google authentication failed. Please try again.');
            onErrorRef.current(message);
          } finally {
            setIsLoading(false);
          }
        },
      });
      initializedClientIdRef.current = clientId;
    } catch (e) {
      console.warn('Google GSI initialize error:', e);
    }
  }, [isScriptLoaded, clientId]);

  useEffect(() => {
    if (!isScriptLoaded || !window.google?.accounts?.id || !clientId || !gsiContainerRef.current) {
      return;
    }
    try {
      const containerWidth = gsiContainerRef.current.clientWidth || 360;
      const buttonWidth = Math.min(Math.max(containerWidth, 220), 400);
      gsiContainerRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(gsiContainerRef.current, {
        type: 'standard',
        theme: variant === 'dark' ? 'filled_black' : 'outline',
        size: 'large',
        text: label.toLowerCase().includes('sign up') ? 'signup_with' : 'continue_with',
        shape: 'rectangular',
        logo_alignment: 'left',
        width: buttonWidth,
      });
    } catch (e) {
      console.warn('Google GSI renderButton error:', e);
    }
  }, [isScriptLoaded, clientId, variant, label]);

  const handleFallbackClick = () => {
    if (disabled || isLoading) return;
    if (!clientId) {
      onError(
        'Google Sign-In is not configured. Set VITE_GOOGLE_CLIENT_ID in your environment variables to enable it.'
      );
      return;
    }
    if (scriptError) {
      onError('Google Sign-In script could not be loaded. Check your internet connection or ad blocker.');
      return;
    }
    onError('Google Sign-In is still initializing. Please try again in a moment.');
  };

  const isDark = variant === 'dark';
  const busy = isLoading || disabled;
  const showOfficialButton = isScriptLoaded && !!clientId && !busy;

  return (
    <div className="w-full space-y-2">
      {busy ? (
        <button
          type="button"
          disabled
          className={`flex h-12 w-full items-center justify-center gap-3 rounded border px-4 font-sans text-sm font-semibold opacity-75 cursor-not-allowed ${
            isDark
              ? 'border-[#2c3d44] bg-[#172F3B] text-white'
              : 'border-[#d9ded9] bg-white text-[#172F3B]'
          }`}
          aria-label={label}
        >
          <Loader2 className="h-4 w-4 animate-spin text-current" />
          <span className="truncate">
            {isLoading
              ? slowWait
                ? 'Waking up server, please wait...'
                : 'Signing in with Google...'
              : label}
          </span>
        </button>
      ) : null}

      <div
        ref={gsiContainerRef}
        className={`flex w-full justify-center min-h-[44px] ${showOfficialButton ? '' : 'hidden'}`}
      />

      {!busy && !showOfficialButton && (
        <button
          type="button"
          onClick={handleFallbackClick}
          className={`flex h-12 w-full items-center justify-center gap-3 rounded border px-4 font-sans text-sm font-semibold transition-all duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${
            isDark
              ? 'border-[#2c3d44] bg-[#172F3B] text-white hover:bg-[#203a47] focus-visible:outline-[#708268]'
              : 'border-[#d9ded9] bg-white text-[#172F3B] hover:border-[#172F3B]/30 hover:bg-[#fbfbf8] focus-visible:outline-[#172F3B]'
          }`}
          aria-label={label}
        >
          <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
            />
          </svg>
          <span className="truncate">{label}</span>
        </button>
      )}
    </div>
  );
}
