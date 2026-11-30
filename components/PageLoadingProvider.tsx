"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import loadingAnimationData from "@/public/loading.json";

export default function PageLoadingProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const animationContainerRef = useRef<HTMLDivElement>(null);
  const animInstanceRef = useRef<any>(null);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isOverlayVisible, setIsOverlayVisible] = useState<boolean>(true);
  const [contentVisible, setContentVisible] = useState<boolean>(false);

  // 1. Polyfill/Mock WebViewJavascriptBridge to prevent mobile browsers / in-app WebViews from crashing
  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        if (!(window as any).WebViewJavascriptBridge) {
          (window as any).WebViewJavascriptBridge = {
            init: () => {},
            registerHandler: () => {},
            callHandler: () => {},
            send: () => {},
          };
        }
      } catch (e) {
        // Ignore any bridge injection errors
      }
    }
  }, []);

  // 2. Safely initialize Lottie player in browser only
  useEffect(() => {
    let isCancelled = false;

    if (typeof window === "undefined") return;

    import("lottie-web")
      .then((lottieModule) => {
        if (isCancelled || !animationContainerRef.current) return;
        const lottie = lottieModule.default || lottieModule;

        try {
          if (!animInstanceRef.current) {
            animInstanceRef.current = lottie.loadAnimation({
              container: animationContainerRef.current,
              renderer: "svg",
              loop: true,
              autoplay: true,
              animationData: loadingAnimationData,
            });
          } else {
            animInstanceRef.current.play();
          }
        } catch (err) {
          console.warn("Lottie initialization skipped:", err);
        }
      })
      .catch((err) => {
        console.warn("Lottie import skipped:", err);
      });

    return () => {
      isCancelled = true;
    };
  }, []);

  // 3. Failsafe timeout: Ensure website content is ALWAYS visible after max 1.2s regardless of any error
  useEffect(() => {
    // Immediately hide content & show loader on route change or initial load
    setContentVisible(false);
    setIsOverlayVisible(true);
    setIsLoading(true);

    try {
      if (animInstanceRef.current) {
        animInstanceRef.current.goToAndPlay(0, true);
      }
    } catch (e) {}

    // Normal smooth transition timer (500ms)
    const normalTimer = setTimeout(() => {
      setContentVisible(true);
      setIsLoading(false);

      const hideOverlayTimer = setTimeout(() => {
        setIsOverlayVisible(false);
      }, 350);

      return () => clearTimeout(hideOverlayTimer);
    }, 500);

    // Hard fallback safety timer (1200ms) to guarantee no infinite stuck state on mobile
    const fallbackTimer = setTimeout(() => {
      setContentVisible(true);
      setIsLoading(false);
      setIsOverlayVisible(false);
    }, 1200);

    return () => {
      clearTimeout(normalTimer);
      clearTimeout(fallbackTimer);
    };
  }, [pathname]);

  // 4. Intercept clicks on internal links to smoothly trigger transition
  useEffect(() => {
    const handleLinkClick = (e: MouseEvent) => {
      try {
        const target = (e.target as HTMLElement).closest("a");
        if (!target) return;

        const href = target.getAttribute("href");
        if (
          href &&
          href.startsWith("/") &&
          !href.startsWith("//") &&
          target.getAttribute("target") !== "_blank"
        ) {
          if (href !== pathname) {
            setContentVisible(false);
            setIsOverlayVisible(true);
            setIsLoading(true);
            if (animInstanceRef.current) {
              animInstanceRef.current.goToAndPlay(0, true);
            }
          }
        }
      } catch (e) {
        // Prevent any click handler crash
      }
    };

    document.addEventListener("click", handleLinkClick, { capture: true });
    return () => document.removeEventListener("click", handleLinkClick, { capture: true });
  }, [pathname]);

  return (
    <>
      {/* Website page content with smooth Fade-In and Fade-Out transitions */}
      <div
        className={`transition-all duration-500 ease-out transform ${
          contentVisible
            ? "opacity-100 translate-y-0 filter-none"
            : "opacity-0 translate-y-2 pointer-events-none select-none"
        }`}
      >
        {children}
      </div>

      {/* Dimmed backdrop overlay and persistent Lottie animation container */}
      <div
        className={`fixed inset-0 z-[99999] flex flex-col items-center justify-center bg-[#0B1220]/75 backdrop-blur-[3px] transition-all duration-300 ease-in-out ${
          isOverlayVisible && isLoading
            ? "opacity-100 pointer-events-auto"
            : "opacity-0 pointer-events-none"
        }`}
        aria-live="polite"
        aria-busy={isLoading}
      >
        <div className="flex flex-col items-center justify-center p-6 text-center select-none">
          {/* Lottie Animation Canvas */}
          <div
            ref={animationContainerRef}
            className="w-36 h-36 sm:w-44 sm:h-44 flex items-center justify-center drop-shadow-2xl"
          />
          <p className="mt-3 text-xs sm:text-sm font-semibold tracking-widest uppercase text-white/95 drop-shadow-md animate-pulse">
            Memuat...
          </p>
        </div>
      </div>
    </>
  );
}
