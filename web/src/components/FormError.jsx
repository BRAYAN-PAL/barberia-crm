import { useId, useLayoutEffect, useRef, useState } from 'react';

export function useFormError() {
  const [error, setError] = useState(null);
  const formRef = useRef(null);
  const summaryRef = useRef(null);
  const errorId = useId();

  useLayoutEffect(() => {
    if (!error) return;
    const target = error.field ? formRef.current?.elements.namedItem(error.field) : summaryRef.current;
    target?.focus();
  }, [error]);

  return {
    error,
    errorId,
    formRef,
    summaryRef,
    show(message, field) { setError(message ? { message, field } : null); },
    clearField(field) { setError((current) => current?.field === field ? null : current); },
    field(name) {
      const invalid = error?.field === name;
      return { name, 'aria-invalid': invalid || undefined, 'aria-describedby': invalid ? errorId : undefined };
    },
  };
}

export function FormError({ feedback, field }) {
  if (!feedback.error || feedback.error.field !== field) return null;
  return <p id={feedback.errorId} ref={field ? undefined : feedback.summaryRef} tabIndex={field ? undefined : -1} className="text-body-sm text-error">
    {feedback.error.message}
  </p>;
}
