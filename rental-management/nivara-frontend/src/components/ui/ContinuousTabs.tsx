"use client";

import { useState, useEffect, type FC } from "react";
import { motion, LayoutGroup } from "motion/react";

/* ---------- Types ---------- */
export interface TabItem {
  id: string;
  label: string;
}

interface ContinuousTabsProps {
  tabs?: TabItem[];
  defaultActiveId?: string;
  activeId?: string;
  onChange?: (id: string) => void;
}

/* ---------- Defaults ---------- */
const DEFAULT_TABS: TabItem[] = [
  { id: "home", label: "Home" },
  { id: "rent", label: "Rent" },
  { id: "applications", label: "Applications" },
];

export const ContinuousTabs: FC<ContinuousTabsProps> = ({
  tabs = DEFAULT_TABS,
  defaultActiveId = "home",
  activeId,
  onChange,
}) => {
  const [active, setActive] = useState<string>(activeId ?? defaultActiveId);
  const [isMounted, setIsMounted] = useState<boolean>(false);

  useEffect(() => {
    requestAnimationFrame(() => setIsMounted(true));
  }, []);

  useEffect(() => {
    if (activeId !== undefined) {
      setActive(activeId);
    }
  }, [activeId]);

  const handleChange = (id: string) => {
    setActive(id);
    onChange?.(id);
  };

  if (!isMounted) return null;

  return (
    <LayoutGroup>
      <nav
        aria-label="Primary quick tabs"
        className="
          relative flex items-center gap-0.5 sm:gap-1 p-1
          rounded-full
          border border-[#e5e3dc] dark:border-[#2c313d]
          bg-[#F6F4EE] dark:bg-[#181b22]
          shadow-[inset_0_1px_2px_rgba(23,47,59,0.05)]
          dark:shadow-[inset_0_1px_2px_rgba(0,0,0,0.4)]
          transition-all duration-300
        "
      >
        {tabs.map((tab) => {
          const isActive = active === tab.id;

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleChange(tab.id)}
              className="relative px-4 py-1.5 sm:px-5 sm:py-1.5 rounded-full outline-none"
            >
              {/* Active pill */}
              {isActive && (
                <motion.div
                  layoutId="active-pill"
                  transition={{
                    type: "spring",
                    stiffness: 380,
                    damping: 30,
                    mass: 0.9,
                  }}
                  className="
                    absolute inset-0 rounded-full
                    bg-white dark:bg-[#2c313d]
                    border border-[#e5e3dc] dark:border-[#3b4252]
                    shadow-[0_1px_3px_rgba(23,47,59,0.08)]
                  "
                />
              )}

              {/* Text */}
              <motion.span
                layout="position"
                className={`relative z-10 text-xs sm:text-sm font-semibold transition-colors duration-200 ${
                  isActive
                    ? "text-[#172F3B] dark:text-[#f4f4f6]"
                    : "text-[#5f6f73] hover:text-[#172F3B] dark:text-[#9aa3b2] dark:hover:text-[#f4f4f6]"
                }`}
              >
                {tab.label}
              </motion.span>
            </button>
          );
        })}
      </nav>
    </LayoutGroup>
  );
};

export default ContinuousTabs;
