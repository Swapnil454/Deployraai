"use client";

import React, { useState } from "react";
import Link from "next/link";
import { LifeBuoy, Mail, MessageSquare, ShieldCheck, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import MarketingPageShell from "../components/MarketingPageShell";
import { useTheme } from "../components/ThemeContext";

export default function ContactPage() {
  const { isLight } = useTheme();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [topic, setTopic] = useState("Migration & Credits");
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const cardCls = isLight
    ? "bg-white border-slate-200/90"
    : "bg-[#0d0e12] border-white/[0.1]";
  const inputCls = isLight
    ? "w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-[14px] text-slate-900 placeholder-slate-400 outline-none focus:border-slate-950"
    : "w-full rounded-lg border border-white/[0.12] bg-[#13151b] px-3.5 py-2.5 text-[14px] text-white placeholder-zinc-500 outline-none focus:border-[#00e599]";

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) {
      toast.error("Please fill in your name, email, and message.");
      return;
    }
    setSubmitted(true);
    toast.success("Thanks for reaching out! Our team will respond within 1 business day.");
  };

  return (
    <MarketingPageShell
      eyebrow="Get in Touch"
      title="Talk with the Deployra"
      accentWord="team."
      description="Whether you are migrating production infrastructure, requesting enterprise SSO/SLA terms, or need technical support, we are here to help."
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Channels */}
        <div className="lg:col-span-5 space-y-4">
          <div className={`rounded-lg border p-6 space-y-3 ${cardCls}`}>
            <div className={`flex items-center gap-2.5 font-semibold text-[16px] ${isLight ? "text-slate-950" : "text-white"}`}>
              <LifeBuoy className={`w-5 h-5 ${isLight ? "text-slate-900" : "text-[#00e599]"}`} />
              <span>Dashboard Support Center</span>
            </div>
            <p className={`text-[13.5px] leading-relaxed ${isLight ? "text-slate-600" : "text-zinc-400"}`}>
              Already have a Deployra account? Open a tracked support case directly from your workspace.
            </p>
            <Link
              href="/dashboard/support"
              className={`inline-flex items-center gap-1.5 text-[13px] font-medium hover:underline underline-offset-2 ${
                isLight ? "text-slate-900" : "text-[#00e599]"
              }`}
            >
              <span>Open Support Center</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className={`rounded-lg border p-6 space-y-3 ${cardCls}`}>
            <div className={`flex items-center gap-2.5 font-semibold text-[16px] ${isLight ? "text-slate-950" : "text-white"}`}>
              <Mail className={`w-5 h-5 ${isLight ? "text-slate-900" : "text-[#00e599]"}`} />
              <span>Direct Channels</span>
            </div>
            <div className={`space-y-2 text-[13.5px] ${isLight ? "text-slate-700" : "text-zinc-300"}`}>
              <p>
                Sales &amp; Migrations:{" "}
                <span className={isLight ? "text-slate-500" : "text-zinc-400"}>sales@deployra.ai</span>
              </p>
              <p>
                Security Disclosures:{" "}
                <span className={isLight ? "text-slate-500" : "text-zinc-400"}>security@deployra.ai</span>
              </p>
              <p>
                Legal &amp; Privacy:{" "}
                <span className={isLight ? "text-slate-500" : "text-zinc-400"}>legal@deployra.ai</span>
              </p>
            </div>
          </div>

          <div className={`rounded-lg border p-6 space-y-2 ${cardCls}`}>
            <div className={`flex items-center gap-2.5 font-semibold text-[15px] ${isLight ? "text-slate-950" : "text-white"}`}>
              <ShieldCheck className={`w-4 h-4 ${isLight ? "text-slate-900" : "text-[#00e599]"}`} />
              <span>Security &amp; Trust Docs</span>
            </div>
            <p className={`text-[13px] ${isLight ? "text-slate-600" : "text-zinc-400"}`}>
              Review our encryption standards, SLA guarantees, and privacy commitments.
            </p>
            <div className={`flex flex-wrap gap-3 pt-1 text-[12.5px] ${isLight ? "text-slate-900" : "text-[#00e599]"}`}>
              <Link href="/security" className="hover:underline">
                Security
              </Link>
              <Link href="/sla" className="hover:underline">
                SLA Policy
              </Link>
              <Link href="/privacy" className="hover:underline">
                Privacy Policy
              </Link>
            </div>
          </div>
        </div>

        {/* Right Contact Form */}
        <div className={`lg:col-span-7 rounded-lg border p-6 sm:p-8 ${cardCls}`}>
          <div className="flex items-center gap-2 mb-6">
            <MessageSquare className={`w-5 h-5 ${isLight ? "text-slate-900" : "text-[#00e599]"}`} />
            <h2 className={`text-[19px] font-semibold ${isLight ? "text-slate-950" : "text-white"}`}>
              Send a message
            </h2>
          </div>

          {submitted ? (
            <div
              className={`rounded-lg border p-6 space-y-3 ${
                isLight
                  ? "bg-slate-50 border-slate-300"
                  : "bg-[#0a1610] border-emerald-500/30"
              }`}
            >
              <h3 className={`text-[16px] font-semibold ${isLight ? "text-slate-950" : "text-white"}`}>
                Message received
              </h3>
              <p className={`text-[14px] leading-relaxed ${isLight ? "text-slate-700" : "text-zinc-300"}`}>
                Thank you, {name}. We have logged your inquiry under <strong>{topic}</strong> and
                will follow up at <strong>{email}</strong> shortly.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSubmitted(false);
                  setMessage("");
                }}
                className={`px-4 py-2 rounded-lg border text-[13px] font-medium cursor-pointer ${
                  isLight
                    ? "border-slate-300 text-slate-900 hover:bg-white"
                    : "border-white/[0.14] text-white hover:bg-white/[0.05]"
                }`}
              >
                Send another inquiry
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={`block text-[12.5px] font-medium mb-1.5 ${isLight ? "text-slate-700" : "text-zinc-300"}`}>
                    Full name
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ada Lovelace"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={`block text-[12.5px] font-medium mb-1.5 ${isLight ? "text-slate-700" : "text-zinc-300"}`}>
                    Work email
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className={inputCls}
                  />
                </div>
              </div>

              <div>
                <label className={`block text-[12.5px] font-medium mb-1.5 ${isLight ? "text-slate-700" : "text-zinc-300"}`}>
                  Topic
                </label>
                <select
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  className={inputCls}
                >
                  <option value="Migration & Credits">Migration &amp; $10K Credits</option>
                  <option value="Enterprise Plan & SSO">Enterprise Plan &amp; SSO</option>
                  <option value="Technical Support">Technical Support</option>
                  <option value="Security & Compliance">Security &amp; Compliance</option>
                </select>
              </div>

              <div>
                <label className={`block text-[12.5px] font-medium mb-1.5 ${isLight ? "text-slate-700" : "text-zinc-300"}`}>
                  How can we help?
                </label>
                <textarea
                  rows={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Tell us about your stack, traffic, or question..."
                  className={`${inputCls} resize-y`}
                />
              </div>

              <button
                type="submit"
                className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-lg font-medium text-[14px] transition-colors cursor-pointer ${
                  isLight
                    ? "bg-slate-950 text-white hover:bg-slate-800"
                    : "bg-white text-black hover:bg-zinc-200"
                }`}
              >
                <span>Submit message</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>
      </div>
    </MarketingPageShell>
  );
}
