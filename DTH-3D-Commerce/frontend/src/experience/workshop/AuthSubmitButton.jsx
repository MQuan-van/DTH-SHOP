/*
From Uiverse.io by gharsh11032000 - https://uiverse.io/gharsh11032000/loud-chicken-53
MIT License, Copyright (c) gharsh11032000 (Harsh Gupta)
*/
import './auth-submit-button.css';

const arrowPath = 'M16.1716 10.9999L10.8076 5.63589L12.2218 4.22168L20 11.9999L12.2218 19.778L10.8076 18.3638L16.1716 12.9999H4V10.9999H16.1716Z';

/** Submit only through the surrounding form's existing onSubmit handler. */
export default function AuthSubmitButton({ children, disabled = false, busy = false }) {
  return <button type="submit" className="dth-auth-submit-button"
    disabled={disabled || busy} aria-busy={busy || undefined}>
    <svg viewBox="0 0 24 24" className="dth-auth-submit-button__arrow dth-auth-submit-button__arrow--in"
      xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><path d={arrowPath} /></svg>
    <span className="dth-auth-submit-button__text">{children}</span>
    <span className="dth-auth-submit-button__circle" aria-hidden="true" />
    <svg viewBox="0 0 24 24" className="dth-auth-submit-button__arrow dth-auth-submit-button__arrow--out"
      xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><path d={arrowPath} /></svg>
  </button>;
}
