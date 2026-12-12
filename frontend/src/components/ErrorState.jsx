import Alert from './Alert';
import Button from './Button';

/** A failed load: the reason, and a way to try again. */
export default function ErrorState({ message, onRetry }) {
  return (
    <div className="mx-auto max-w-md space-y-4 py-12 text-center">
      <Alert>{message}</Alert>
      <Button variant="secondary" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}
