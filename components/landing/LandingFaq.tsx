"use client";

import { useState } from "react";

const questions = [
  { question: "Can I try it?", answer: "Yes. The live demo is available at the Try the Live Demo link and uses sample data." },
  { question: "What does PRMS cover?", answer: "Patient records, clinical care, appointments, pharmacy, laboratory, invoices and payments." },
  { question: "Who can see clinical records?", answer: "Doctors and Administrators can view clinical records. Doctors are limited to their permitted encounters." },
  { question: "Can a doctor be double-booked?", answer: "No. PRMS refuses an appointment when the selected doctor already has an overlapping appointment." },
  { question: "How are payments protected?", answer: "Payment routes require an authenticated user, and billing policy allows payment recording only for Receptionists." },
];

export function LandingFaq() {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  return (
    <section className="faq-section" aria-labelledby="faq-title">
      <div className="section-heading"><p className="eyebrow">Questions</p><h2 id="faq-title">A few useful answers.</h2></div>
      <div className="faq-list">
        {questions.map((item, index) => {
          const isOpen = openIndex === index;
          const panelId = `faq-answer-${index}`;
          return (
            <div className="faq-item" key={item.question}>
              <h3><button type="button" aria-expanded={isOpen} aria-controls={panelId} onClick={() => setOpenIndex(isOpen ? null : index)}>{item.question}<span aria-hidden="true" className={isOpen ? "faq-chevron is-open" : "faq-chevron"}>⌄</span></button></h3>
              <div id={panelId} className="faq-answer" hidden={!isOpen}>{item.answer}</div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
