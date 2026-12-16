import React from 'react';
import { Cpu, HardDrive, Lock, ShieldCheck, Smartphone, WifiOff } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

export const PrivacyAboutView: React.FC = () => {
  const pillars = [
    {
      icon: Lock,
      title: 'Zero Server Uploads',
      body: 'Your photos, signatures, Aadhaar/PAN scans, and PDFs never leave your device. There is no cloud bucket, no upload endpoint, and no telemetry.',
    },
    {
      icon: Cpu,
      title: 'On-Device Canvas & pdf-lib',
      body: 'Image compression, pixel-level signature cleanup, and PDF merging run directly in your browser memory via HTML5 Canvas and pure client-side JavaScript.',
    },
    {
      icon: HardDrive,
      title: 'Budget-Phone Memory Safety',
      body: 'Large batches are queued sequentially one file at a time, and temporary object URLs are revoked immediately after download to prevent RAM spikes.',
    },
    {
      icon: WifiOff,
      title: 'Works 100% Offline',
      body: 'Installed as a Progressive Web App, PixelVault caches its interface and processing modules locally so you can resize exam forms even in airplane mode.',
    },
  ];

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-800 p-5 sm:p-7">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="w-4 h-4" />
              <span>Local-First Architecture</span>
            </div>
            <h1 className="font-display font-bold text-xl sm:text-2xl text-slate-900 dark:text-white">
              Privacy by Design — Nothing Leaves Your Device
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              PixelVault was built for sensitive personal documents like exam applications, identity cards, and private PDFs. Every byte is processed inside your browser sandbox.
            </p>
          </div>
          <div className="shrink-0">
            <PWAInstallButton variant="full" />
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {pillars.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.title}
              className="rounded-2xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-800 p-5 space-y-2.5"
            >
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <Icon className="w-5 h-5" />
              </div>
              <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
                {item.title}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {item.body}
              </p>
            </div>
          );
        })}
      </div>

      <section className="rounded-2xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white">
              Verify Offline Mode Yourself
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Turn on Airplane Mode or disconnect Wi-Fi — all twelve tools continue running at full speed.
            </p>
          </div>
        </div>
        <span className="text-xs font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
          0 network uploads
        </span>
      </section>
    </div>
  );
};
