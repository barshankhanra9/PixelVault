import React, { createContext, useCallback, useContext, useState } from 'react';
import {
  EXAM_PRESETS_SEO,
  HOME_SEO,
  ToolMeta,
  getToolById,
  getToolByPath,
} from '../types/tools';

export interface SharePayload {
  title: string;
  message: string;
  url: string;
  tool: ToolMeta | null;
}

interface ShareContextValue {
  activeShare: SharePayload | null;
  copiedToast: boolean;
  openShareForTool: (toolId?: ToolMeta['id'] | null) => Promise<void>;
  openShareModalDirect: (toolId?: ToolMeta['id'] | null) => void;
  closeShareModal: () => void;
  copyLink: (url: string) => Promise<void>;
}

const ShareContext = createContext<ShareContextValue | null>(null);

function buildSharePayload(toolId?: ToolMeta['id'] | null): SharePayload {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://pixelvault.barshankhanra9.workers.dev';
  let tool: ToolMeta | null = null;

  if (toolId) {
    tool = getToolById(toolId);
  } else if (typeof window !== 'undefined') {
    tool = getToolByPath(window.location.pathname);
  }

  if (tool) {
    return {
      title: tool.seoTitle,
      message: tool.shareMessage,
      url: `${origin}${tool.path}`,
      tool,
    };
  }

  if (typeof window !== 'undefined' && window.location.pathname.replace(/\/+$/, '') === '/exam-presets') {
    return {
      title: EXAM_PRESETS_SEO.title,
      message: EXAM_PRESETS_SEO.shareMessage,
      url: `${origin}/exam-presets`,
      tool: null,
    };
  }

  return {
    title: HOME_SEO.title,
    message: HOME_SEO.shareMessage,
    url: `${origin}/`,
    tool: null,
  };
}

function isMobileShareDevice(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const mobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  const coarsePointer =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  return (mobileUa || coarsePointer) && typeof navigator.share === 'function';
}

export const ShareProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeShare, setActiveShare] = useState<SharePayload | null>(null);
  const [copiedToast, setCopiedToast] = useState(false);

  const copyLink = useCallback(async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = url;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopiedToast(true);
    setTimeout(() => setCopiedToast(false), 2200);
  }, []);

  const openShareModalDirect = useCallback((toolId?: ToolMeta['id'] | null) => {
    setActiveShare(buildSharePayload(toolId));
  }, []);

  const openShareForTool = useCallback(async (toolId?: ToolMeta['id'] | null) => {
    const payload = buildSharePayload(toolId);

    if (isMobileShareDevice()) {
      try {
        await navigator.share({
          title: payload.title,
          text: payload.message,
          url: payload.url,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
        // Fallback to ShareModal if native share fails
      }
    }

    setActiveShare(payload);
  }, []);

  const closeShareModal = useCallback(() => {
    setActiveShare(null);
  }, []);

  return (
    <ShareContext.Provider
      value={{
        activeShare,
        copiedToast,
        openShareForTool,
        openShareModalDirect,
        closeShareModal,
        copyLink,
      }}
    >
      {children}
    </ShareContext.Provider>
  );
};

export function useShare(): ShareContextValue {
  const ctx = useContext(ShareContext);
  if (!ctx) {
    throw new Error('useShare must be used within a ShareProvider');
  }
  return ctx;
}
