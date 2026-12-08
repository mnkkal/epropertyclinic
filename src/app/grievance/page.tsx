"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Shield, Clock, CheckCircle, AlertTriangle, ArrowLeft, Send, Mail, MapPin } from "lucide-react";

export default function GrievancePage() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [category, setCategory] = useState("fraud");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [successTicket, setSuccessTicket] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/grievances", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, phone, email, category, subject, description }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSuccessTicket(data.ticketNumber);
      } else {
        setError(data.error || "Failed to submit grievance. Please try again.");
      }
    } catch {
      setError("Network error submitting grievance. Please email grievance@epropertyclinic.in directly.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF6F0] text-[#262A2B] py-12 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto space-y-8">
        {/* Navigation */}
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs font-bold text-[#616D6E] hover:text-[#51A7B0] transition"
        >
          <ArrowLeft size={14} /> Back to Property Clinic
        </Link>

        {/* Header */}
        <div className="bg-white rounded-3xl p-8 border border-[#D5E7E9] shadow-sm space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EFF7F8] text-[#51A7B0] text-xs font-black uppercase tracking-wider">
            <Shield size={14} />
            <span>Statutory Compliance · IT Rules 2021 & DPDP Act 2023</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-black text-[#262A2B] tracking-tight">
            Grievance Redressal Mechanism
          </h1>

          <p className="text-sm text-[#616D6E] leading-relaxed">
            In accordance with Rule 3(2) of the Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021 and the Digital Personal Data Protection Act, 2023, the details of the Grievance Officer and redressal process for Property Clinic are published below.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[#F2E6D8]">
            <div className="space-y-1.5">
              <span className="text-xs font-bold text-[#616D6E] uppercase block">Grievance Officer</span>
              <p className="text-sm font-bold text-[#262A2B]">Nodal Grievance Officer</p>
              <p className="text-xs text-[#616D6E]">Property Clinic Technologies Private Limited</p>
              <div className="flex items-center gap-2 text-xs text-[#51A7B0] font-bold mt-1">
                <Mail size={12} />
                <a href="mailto:grievance@epropertyclinic.in">grievance@epropertyclinic.in</a>
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-bold text-[#616D6E] uppercase block">Nagpur Secretariat</span>
              <div className="flex items-start gap-2 text-xs text-[#616D6E]">
                <MapPin size={14} className="text-[#51A7B0] shrink-0 mt-0.5" />
                <span>C-Scheme & Vaishali Nagar, Nagpur, Maharashtra 302021, India</span>
              </div>
              <div className="pt-2 flex items-center gap-4 text-xs font-bold text-[#262A2B]">
                <span className="inline-flex items-center gap-1 text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                  <Clock size={12} /> Ack: 24 Hours
                </span>
                <span className="inline-flex items-center gap-1 text-blue-700 bg-blue-50 px-2 py-0.5 rounded">
                  <Clock size={12} /> Resolution: 15 Days
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Complaint Form */}
        <div className="bg-white rounded-3xl p-8 border border-[#D5E7E9] shadow-sm space-y-6">
          <div>
            <h2 className="text-lg font-black text-[#262A2B]">Submit a Formal Grievance</h2>
            <p className="text-xs text-[#616D6E] mt-1">
              Every complaint is logged with an immutable timestamp and assigned a statutory tracking ticket.
            </p>
          </div>

          {successTicket ? (
            <div className="p-6 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle size={24} />
              </div>
              <h3 className="font-black text-emerald-900 text-base">Grievance Successfully Registered</h3>
              <p className="text-xs text-emerald-800">
                Your ticket number is <strong className="font-mono text-emerald-950 font-bold">{successTicket}</strong>.
              </p>
              <p className="text-xs text-emerald-700 max-w-md mx-auto">
                An acknowledgment has been logged. Under IT Rules 2021, our Grievance Officer will review your submission within 24 hours and resolve it within 15 days.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-center gap-2 text-xs font-bold text-rose-800">
                  <AlertTriangle size={14} className="shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#262A2B] mb-1">Your Full Name *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Rahul Sharma"
                    className="w-full px-4 py-2.5 rounded-xl border border-[#CCE2E5] text-xs font-medium focus:outline-none focus:border-[#51A7B0]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#262A2B] mb-1">Mobile Number (10 Digits) *</label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="9876543210"
                    className="w-full px-4 py-2.5 rounded-xl border border-[#CCE2E5] text-xs font-medium focus:outline-none focus:border-[#51A7B0]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#262A2B] mb-1">Email Address (Optional)</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full px-4 py-2.5 rounded-xl border border-[#CCE2E5] text-xs font-medium focus:outline-none focus:border-[#51A7B0]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#262A2B] mb-1">Grievance Category *</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-[#CCE2E5] text-xs font-bold focus:outline-none focus:border-[#51A7B0] bg-white"
                  >
                    <option value="fraud">Fraudulent Listing / Broker Spam</option>
                    <option value="dpdp">Data Privacy / Personal Data (DPDP)</option>
                    <option value="impersonation">Identity Theft / Impersonation</option>
                    <option value="content">Inappropriate Content or Photos</option>
                    <option value="other">Other Statutory Complaint</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#262A2B] mb-1">Subject *</label>
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Summary of the issue"
                  className="w-full px-4 py-2.5 rounded-xl border border-[#CCE2E5] text-xs font-medium focus:outline-none focus:border-[#51A7B0]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#262A2B] mb-1">Description & Evidence Details *</label>
                <textarea
                  required
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Please provide full details, including listing codes (e.g. VSG-JPR-1015) or phone numbers involved."
                  className="w-full px-4 py-2.5 rounded-xl border border-[#CCE2E5] text-xs font-medium focus:outline-none focus:border-[#51A7B0]"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-2xl bg-[#51A7B0] hover:bg-[#A03D20] text-white font-bold text-xs transition flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-[#51A7B0]/20"
              >
                {loading ? (
                  <span>Recording Grievance...</span>
                ) : (
                  <>
                    <Send size={14} />
                    <span>Submit Grievance to Officer</span>
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
