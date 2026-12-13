import { Link } from 'react-router';
import { APP_NAME } from '../brand';

/** The brand mark: a ticket stub, plus the wordmark. Links to `to`, the home page by default. */
export default function Logo({ inverted = false, to = '/' }) {
  return (
    <Link to={to} className="inline-flex items-center gap-2 font-bold tracking-tight">
      <svg viewBox="0 0 32 32" className="size-8" aria-hidden="true">
        <rect width="32" height="32" rx="8" fill={inverted ? '#fff' : '#4338ca'} />
        <path
          d="M8 11a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a3 3 0 0 0 0 6v2a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2v-2a3 3 0 0 0 0-6z"
          fill="#fb7185"
        />
      </svg>
      <span className={`text-xl ${inverted ? 'text-white' : 'text-brand-900'}`}>{APP_NAME}</span>
    </Link>
  );
}
