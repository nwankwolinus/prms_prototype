"use client";

import { useState, type FormEvent } from "react";

type FormValues = {
  name: string;
  email: string;
  phone: string;
  date: string;
  time: string;
  facility: string;
  role: string;
  consent: boolean;
};

const initialValues: FormValues = {
  name: "", email: "", phone: "+234", date: "", time: "", facility: "", role: "", consent: false,
};

export function DemoForm() {
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [complete, setComplete] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  function update(field: keyof FormValues, value: string | boolean) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: "" }));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || complete) return;
    const nextErrors: Record<string, string> = {};
    if (!values.name.trim()) nextErrors.name = "Enter your name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) nextErrors.email = "Enter a valid email address.";
    if (!/^\+234\d{10}$/.test(values.phone.replace(/[\s()-]/g, ""))) nextErrors.phone = "Enter a valid Nigerian phone number starting with +234.";
    if (!values.date) nextErrors.date = "Choose a preferred date.";
    else if (values.date < new Date().toISOString().slice(0, 10)) nextErrors.date = "Choose today or a future date.";
    if (!values.time) nextErrors.time = "Choose a preferred time.";
    if (!values.facility.trim()) nextErrors.facility = "Enter your facility name.";
    if (!values.role) nextErrors.role = "Choose your role.";
    if (!values.consent) nextErrors.consent = "Consent is required.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    setSubmitting(true);
    setComplete(true);
    setSubmitting(false);
  }

  if (complete) return <p className="form-success" role="status">Thanks, this form is a design prototype.</p>;

  return (
    <form noValidate onSubmit={handleSubmit}>
      <label>Name<input name="name" autoComplete="name" value={values.name} onChange={(event) => update("name", event.target.value)} aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? "name-error" : undefined} />{errors.name && <small id="name-error" className="field-error">{errors.name}</small>}</label>
      <label>Email<input type="email" name="email" autoComplete="email" value={values.email} onChange={(event) => update("email", event.target.value)} aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? "email-error" : undefined} />{errors.email && <small id="email-error" className="field-error">{errors.email}</small>}</label>
      <label>Phone<input type="tel" name="phone" autoComplete="tel" value={values.phone} onChange={(event) => update("phone", event.target.value)} aria-invalid={Boolean(errors.phone)} aria-describedby={errors.phone ? "phone-error" : undefined} />{errors.phone && <small id="phone-error" className="field-error">{errors.phone}</small>}</label>
      <label>Preferred date<input type="date" name="date" value={values.date} onChange={(event) => update("date", event.target.value)} aria-invalid={Boolean(errors.date)} aria-describedby={errors.date ? "date-error" : undefined} />{errors.date && <small id="date-error" className="field-error">{errors.date}</small>}</label>
      <label>Preferred time<select name="time" value={values.time} onChange={(event) => update("time", event.target.value)} aria-invalid={Boolean(errors.time)} aria-describedby={errors.time ? "time-error" : undefined}><option value="">Select a time</option><option>Morning</option><option>Afternoon</option></select>{errors.time && <small id="time-error" className="field-error">{errors.time}</small>}</label>
      <label>Facility name<input name="facility" value={values.facility} onChange={(event) => update("facility", event.target.value)} aria-invalid={Boolean(errors.facility)} aria-describedby={errors.facility ? "facility-error" : undefined} />{errors.facility && <small id="facility-error" className="field-error">{errors.facility}</small>}</label>
      <label>Your role<select name="role" value={values.role} onChange={(event) => update("role", event.target.value)} aria-invalid={Boolean(errors.role)} aria-describedby={errors.role ? "role-error" : undefined}><option value="">Select your role</option><option>Hospital administrator</option><option>Clinician</option><option>IT / operations</option><option>Other</option></select>{errors.role && <small id="role-error" className="field-error">{errors.role}</small>}</label>
      <label className="consent"><input type="checkbox" name="consent" checked={values.consent} onChange={(event) => update("consent", event.target.checked)} /> I agree to be contacted about this demonstration.</label>
      {errors.consent && <small className="field-error consent-error">{errors.consent}</small>}
      <button className="button button-orange submit" type="submit" disabled={submitting}>Book Your Free Demo</button>
    </form>
  );
}
