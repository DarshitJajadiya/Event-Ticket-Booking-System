import { buttonClass } from './buttonStyles';

/** Button with a 44px minimum touch target. */
export default function Button({ variant = 'primary', className = '', type = 'button', ...props }) {
  return <button type={type} className={buttonClass(variant, className)} {...props} />;
}
