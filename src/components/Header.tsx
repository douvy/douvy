import React, { useEffect, useRef } from 'react';
import { useTheme } from '@/contexts/ThemeContext';
import HeaderCharacter from './HeaderCharacter';

interface HeaderProps {
  isProfilePictureVisible: boolean;
}

export default function Header({ isProfilePictureVisible }: HeaderProps): React.ReactElement {
  const { theme, toggleTheme } = useTheme();
  // Set by HeaderCharacter: starts its roll to the theme button
  const rollRef = useRef<(() => boolean) | null>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (
        !(
          // Leave browser shortcuts alone (Cmd+L is the address bar, Cmd+D bookmarks)
          event.metaKey ||
          event.ctrlKey ||
          event.altKey ||
          event.target instanceof HTMLInputElement ||
          event.target instanceof HTMLTextAreaElement ||
          event.target instanceof HTMLSelectElement
        )
      ) {
        if (event.key === "l" || event.key === "L" || event.key === "d" || event.key === "D") {
          toggleTheme();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [toggleTheme]);

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 transition-colors duration-300 ease-in-out ${
        theme === 'dark'
          ? 'bg-[#111216]'
          : 'bg-[#f5f5f3]'
      }`}
    >
      <div className="flex justify-center py-4">
        <div className={`w-full md:w-10/12 lg:w-8/12 mx-4 md:mx-0 md:px-4 pb-4 border-b transition-colors duration-300 ease-in-out ${
          theme === 'dark'
            ? 'border-[#20252c]'
            : 'border-[#dde9f7]'
        }`}>
          {/* relative: the character is positioned along this row */}
          <div className="relative flex justify-end items-center">
            <HeaderCharacter visible={!isProfilePictureVisible} theme={theme} onBonk={toggleTheme} rollRef={rollRef} />
            <button
              onClick={() => {
                // The character rolls over and headbutts the button, which
                // switches the theme. If it can't, switch it here.
                if (!rollRef.current?.()) toggleTheme();
              }}
              className={`inline-block relative w-auto h-8 sm:h-10 rounded-md overflow-hidden border-y-2 border-x-2 border-b-solid transition-colors duration-300 ease-in-out font-vulf mr-1 sm:mr-0 ${
                theme === 'dark' 
                  ? 'border-dark-border hover:border-dark-border-hover'
                  : 'border-light-border hover:border-light-border-hover'
              }`}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode - Press the '${theme === 'dark' ? 'l' : 'd'}' key as a shortcut`}
            >
              <span className={`flex items-center justify-between w-full h-full px-2 sm:px-2.5 transition-colors duration-300 ease-in-out ${
                theme === 'dark'
                  ? 'text-white bg-dark-bg hover:bg-dark-bg-hover'
                  : 'text-light-text bg-light-bg hover:bg-light-bg-hover'
              }`}>
                <span className="text-[10px] sm:text-xs font-semibold italic">
                  {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
                </span>
                <span className={`hotkey flex items-center justify-center w-4 h-4 sm:w-5 sm:h-5 rounded ml-1 my-0 border ${
                  theme === 'dark'
                    ? 'bg-dark-element border-dark-element-border'
                    : 'bg-light-hotkey-bg border-light-element-border'
                }`}>
                  <span className={`text-[10px] sm:text-xs font-bold leading-none ${
                    theme === 'dark' ? 'text-white' : 'text-light-hotkey'
                  }`}>{theme === 'dark' ? 'L' : 'D'}</span>
                </span>
              </span>

              <span className={`absolute bottom-0 left-0 right-0 h-[2px] transition-colors duration-300 ease-in-out ${
                theme === 'dark' ? 'bg-dark-shadow' : 'bg-light-element'
              }`}></span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}