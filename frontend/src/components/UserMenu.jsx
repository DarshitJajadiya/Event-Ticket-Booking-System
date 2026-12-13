import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';

/**
 * The signed-in user's avatar and name, opening a menu with Profile and Sign out.
 * Follows the menu-button pattern: arrow keys move between items, Escape or a
 * click outside closes it, and focus returns to the button.
 */
export default function UserMenu({ user, onOpen, onSignOut }) {
  const menuId = useId();
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);

  const items = () => [...(menuRef.current?.querySelectorAll('[role="menuitem"]') ?? [])];

  useEffect(() => {
    if (!open) return undefined;
    items()[0]?.focus();

    function onPointerDown(event) {
      if (!containerRef.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  function toggle() {
    if (!open) onOpen?.();
    setOpen(!open);
  }

  function close({ restoreFocus = true } = {}) {
    setOpen(false);
    if (restoreFocus) buttonRef.current?.focus();
  }

  function onMenuKeyDown(event) {
    const list = items();
    const index = list.indexOf(document.activeElement);
    const moves = {
      ArrowDown: (index + 1) % list.length,
      ArrowUp: (index - 1 + list.length) % list.length,
      Home: 0,
      End: list.length - 1,
    };
    if (event.key in moves) {
      event.preventDefault();
      list[moves[event.key]].focus();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      close();
    } else if (event.key === 'Tab') {
      close({ restoreFocus: false });
    }
  }

  const itemClass =
    'flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-100 focus:bg-slate-100 focus:outline-none';

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label={`Account menu for ${user.name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={toggle}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' && !open) {
            event.preventDefault();
            toggle();
          }
        }}
        className="flex min-h-11 items-center gap-2 rounded-full py-1 pr-2 pl-1 text-slate-700 transition hover:bg-slate-100 sm:pr-3"
      >
        <span
          className="inline-flex size-9 items-center justify-center rounded-full bg-brand-100 text-sm font-bold text-brand-700"
          aria-hidden="true"
        >
          {user.name.charAt(0).toUpperCase()}
        </span>
        <span className="hidden max-w-40 truncate text-sm font-medium sm:block">{user.name}</span>
        <svg
          viewBox="0 0 20 20"
          fill="currentColor"
          className={`size-4 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        >
          <path fillRule="evenodd" d="M5.22 8.22a.75.75 0 0 1 1.06 0L10 11.94l3.72-3.72a.75.75 0 1 1 1.06 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L5.22 9.28a.75.75 0 0 1 0-1.06Z" clipRule="evenodd" />
        </svg>
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-64 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
          <div className="border-b border-slate-100 px-3 pt-1 pb-3">
            <p className="truncate text-sm font-semibold text-slate-900">{user.name}</p>
            <p className="truncate text-xs text-slate-500">{user.email}</p>
          </div>
          <div ref={menuRef} id={menuId} role="menu" aria-label="Account" onKeyDown={onMenuKeyDown} className="pt-2">
            <Link to="/profile" role="menuitem" tabIndex={-1} className={itemClass} onClick={() => close({ restoreFocus: false })}>
              <svg viewBox="0 0 20 20" fill="currentColor" className="size-5 text-slate-400" aria-hidden="true">
                <path d="M10 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM3.47 15.15a.75.75 0 0 0 .35.98A13.94 13.94 0 0 0 10 17.5c2.22 0 4.32-.52 6.18-1.37a.75.75 0 0 0 .35-.98 7 7 0 0 0-13.06 0Z" />
              </svg>
              Profile
            </Link>
            <button
              type="button"
              role="menuitem"
              tabIndex={-1}
              className={`${itemClass} text-accent-500 hover:bg-accent-400/10 focus:bg-accent-400/10`}
              onClick={() => {
                setOpen(false);
                onSignOut();
              }}
            >
              <svg viewBox="0 0 20 20" fill="currentColor" className="size-5" aria-hidden="true">
                <path fillRule="evenodd" d="M3 4.25A2.25 2.25 0 0 1 5.25 2h5.5A2.25 2.25 0 0 1 13 4.25v2a.75.75 0 0 1-1.5 0v-2a.75.75 0 0 0-.75-.75h-5.5a.75.75 0 0 0-.75.75v11.5c0 .41.34.75.75.75h5.5a.75.75 0 0 0 .75-.75v-2a.75.75 0 0 1 1.5 0v2A2.25 2.25 0 0 1 10.75 18h-5.5A2.25 2.25 0 0 1 3 15.75V4.25Zm12.22 2.53a.75.75 0 0 1 1.06 0l2.69 2.69a.75.75 0 0 1 0 1.06l-2.69 2.69a.75.75 0 1 1-1.06-1.06l1.41-1.41H7.75a.75.75 0 0 1 0-1.5h8.88l-1.41-1.41a.75.75 0 0 1 0-1.06Z" clipRule="evenodd" />
              </svg>
              Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
