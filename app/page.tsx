'use client';

import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
} from 'react';
import {
  FiSend,
  FiPlus,
  FiMenu,
  FiX,
  FiMessageCircle,
  FiClock,
  FiTrash2,
  FiChevronLeft,
} from 'react-icons/fi';
import {
  HiOutlineChatBubbleLeftRight,
  HiOutlineSparkles,
  HiOutlineLightBulb,
  HiOutlineBookOpen,
  HiOutlineRocketLaunch,
} from 'react-icons/hi2';
import { callAIAgent, extractText } from '@/lib/aiAgent';

// ─── Constants ──────────────────────────────────────────────────
const AGENT_ID = '698bbcec036b365400497da7';
const STORAGE_KEY = 'chatbot_conversations';
const ACTIVE_KEY = 'chatbot_active_conversation';

// ─── Types ──────────────────────────────────────────────────────
interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}

interface Conversation {
  id: string;
  sessionId: string;
  title: string;
  messages: Message[];
  createdAt: number;
  updatedAt: number;
}

// ─── Utility Functions ──────────────────────────────────────────
function generateId(): string {
  return (
    Date.now().toString(36) +
    '-' +
    Math.random().toString(36).substring(2, 11)
  );
}

function generateUUID(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(
    /[xy]/g,
    function (c) {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    }
  );
}

function formatRelativeTime(timestamp: number): string {
  const now = Date.now();
  const diff = now - timestamp;
  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (seconds < 60) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString();
}

function formatMessageTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function generateTitle(message: string): string {
  const cleaned = message.trim().replace(/\n/g, ' ');
  if (cleaned.length <= 40) return cleaned;
  return cleaned.substring(0, 40) + '...';
}

function loadConversations(): Conversation[] {
  if (typeof window === 'undefined') return [];
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return [];
    const parsed = JSON.parse(stored);
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch {
    return [];
  }
}

function saveConversations(conversations: Conversation[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations));
  } catch {
    // Storage may be full; silently fail
  }
}

function loadActiveId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return localStorage.getItem(ACTIVE_KEY);
  } catch {
    return null;
  }
}

function saveActiveId(id: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(ACTIVE_KEY, id);
  } catch {
    // silently fail
  }
}

// ─── Typing Indicator Component ─────────────────────────────────
function TypingIndicator() {
  return (
    <div className="flex items-start gap-3 px-4 py-2">
      <div
        className="flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center"
        style={{ background: 'hsl(160 85% 35%)' }}
      >
        <HiOutlineSparkles className="w-4 h-4 text-white" />
      </div>
      <div
        className="px-4 py-3 rounded-2xl rounded-tl-md max-w-fit"
        style={{
          background: 'rgba(255,255,255,0.75)',
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
          border: '1px solid rgba(255,255,255,0.18)',
          boxShadow: '0 4px 16px rgba(0,0,0,0.06)',
        }}
      >
        <div className="flex gap-1.5 items-center h-5">
          <span
            className="w-2 h-2 rounded-full animate-bounce"
            style={{
              background: 'hsl(160 85% 35%)',
              animationDelay: '0ms',
              animationDuration: '1.2s',
            }}
          />
          <span
            className="w-2 h-2 rounded-full animate-bounce"
            style={{
              background: 'hsl(160 85% 35%)',
              animationDelay: '200ms',
              animationDuration: '1.2s',
            }}
          />
          <span
            className="w-2 h-2 rounded-full animate-bounce"
            style={{
              background: 'hsl(160 85% 35%)',
              animationDelay: '400ms',
              animationDuration: '1.2s',
            }}
          />
        </div>
      </div>
    </div>
  );
}

// ─── Starter Prompt Component ───────────────────────────────────
function StarterPrompts({
  onSelect,
}: {
  onSelect: (prompt: string) => void;
}) {
  const prompts = [
    {
      icon: <HiOutlineLightBulb className="w-5 h-5" />,
      label: 'Explain a concept',
      text: 'Can you explain what machine learning is in simple terms?',
    },
    {
      icon: <HiOutlineBookOpen className="w-5 h-5" />,
      label: 'Help me learn',
      text: 'I want to learn about web development. Where should I start?',
    },
    {
      icon: <HiOutlineRocketLaunch className="w-5 h-5" />,
      label: 'Brainstorm ideas',
      text: 'Help me brainstorm ideas for a side project',
    },
    {
      icon: <HiOutlineChatBubbleLeftRight className="w-5 h-5" />,
      label: 'General question',
      text: 'What are the most important productivity tips for remote workers?',
    },
  ];

  return (
    <div className="flex flex-col items-center justify-center h-full px-6 py-12">
      <div className="mb-8 text-center">
        <div
          className="w-16 h-16 mx-auto mb-5 rounded-2xl flex items-center justify-center"
          style={{
            background:
              'linear-gradient(135deg, hsl(160 85% 35%), hsl(160 70% 45%))',
            boxShadow: '0 8px 24px hsla(160, 85%, 35%, 0.25)',
          }}
        >
          <HiOutlineSparkles className="w-8 h-8 text-white" />
        </div>
        <h2
          className="text-2xl font-semibold mb-2"
          style={{
            color: 'hsl(160 35% 8%)',
            letterSpacing: '-0.01em',
          }}
        >
          Chatbot Agent
        </h2>
        <p
          className="text-base"
          style={{
            color: 'hsl(160 25% 40%)',
            lineHeight: '1.55',
          }}
        >
          Start a conversation or choose a suggestion below
        </p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-lg">
        {prompts.map((prompt, idx) => (
          <button
            key={idx}
            onClick={() => onSelect(prompt.text)}
            className="flex items-center gap-3 px-4 py-3.5 text-left rounded-xl transition-all duration-200 group"
            style={{
              background: 'rgba(255,255,255,0.75)',
              backdropFilter: 'blur(16px)',
              WebkitBackdropFilter: 'blur(16px)',
              border: '1px solid hsl(160 28% 88%)',
              color: 'hsl(160 35% 12%)',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = 'hsl(160 85% 35%)';
              e.currentTarget.style.background = 'rgba(255,255,255,0.9)';
              e.currentTarget.style.boxShadow =
                '0 4px 16px hsla(160, 85%, 35%, 0.1)';
              e.currentTarget.style.transform = 'translateY(-1px)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = 'hsl(160 28% 88%)';
              e.currentTarget.style.background = 'rgba(255,255,255,0.75)';
              e.currentTarget.style.boxShadow = 'none';
              e.currentTarget.style.transform = 'translateY(0)';
            }}
          >
            <span
              className="flex-shrink-0 w-9 h-9 rounded-lg flex items-center justify-center"
              style={{
                background: 'hsl(160 30% 93%)',
                color: 'hsl(160 85% 35%)',
              }}
            >
              {prompt.icon}
            </span>
            <span
              className="text-sm font-medium"
              style={{ lineHeight: '1.4' }}
            >
              {prompt.label}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ─── Main Page Component ────────────────────────────────────────
export default function Home() {
  // ── State ─────────────────────────────────────────────────────
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<
    string | null
  >(null);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [isMobile, setIsMobile] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  // ── Refs ──────────────────────────────────────────────────────
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);

  // ── Derived State ─────────────────────────────────────────────
  const activeConversation = useMemo(() => {
    if (!activeConversationId) return null;
    return conversations.find((c) => c.id === activeConversationId) || null;
  }, [conversations, activeConversationId]);

  const messages = useMemo(() => {
    if (!activeConversation) return [];
    return Array.isArray(activeConversation.messages)
      ? activeConversation.messages
      : [];
  }, [activeConversation]);

  // ── Effects ───────────────────────────────────────────────────
  // Hydrate from localStorage
  useEffect(() => {
    const storedConversations = loadConversations();
    const storedActiveId = loadActiveId();
    setConversations(storedConversations);
    if (
      storedActiveId &&
      storedConversations.some((c) => c.id === storedActiveId)
    ) {
      setActiveConversationId(storedActiveId);
    }
    setHydrated(true);
  }, []);

  // Save conversations to localStorage
  useEffect(() => {
    if (hydrated) {
      saveConversations(conversations);
    }
  }, [conversations, hydrated]);

  // Save active conversation id
  useEffect(() => {
    if (hydrated && activeConversationId) {
      saveActiveId(activeConversationId);
    }
  }, [activeConversationId, hydrated]);

  // Auto-scroll to bottom
  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isLoading]);

  // Handle responsive
  useEffect(() => {
    const check = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
      if (mobile) {
        setSidebarOpen(false);
      }
    };
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  // Auto-resize textarea
  const resizeTextarea = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const maxHeight = 4 * 24; // ~4 lines
    el.style.height = Math.min(el.scrollHeight, maxHeight) + 'px';
  }, []);

  useEffect(() => {
    resizeTextarea();
  }, [inputValue, resizeTextarea]);

  // ── Handlers ──────────────────────────────────────────────────
  const createNewConversation = useCallback((): Conversation => {
    const now = Date.now();
    const newConv: Conversation = {
      id: generateId(),
      sessionId: generateUUID(),
      title: 'New Chat',
      messages: [],
      createdAt: now,
      updatedAt: now,
    };
    return newConv;
  }, []);

  const handleNewChat = useCallback(() => {
    const newConv = createNewConversation();
    setConversations((prev) => [newConv, ...prev]);
    setActiveConversationId(newConv.id);
    setInputValue('');
    if (isMobile) setSidebarOpen(false);
  }, [createNewConversation, isMobile]);

  const handleSelectConversation = useCallback(
    (id: string) => {
      setActiveConversationId(id);
      if (isMobile) setSidebarOpen(false);
    },
    [isMobile]
  );

  const handleDeleteConversation = useCallback(
    (id: string, e: React.MouseEvent) => {
      e.stopPropagation();
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeConversationId === id) {
        setActiveConversationId(null);
      }
    },
    [activeConversationId]
  );

  const extractResponseText = useCallback(
    (data: any): string => {
      // First try raw_response
      if (data.raw_response && typeof data.raw_response === 'string') {
        return data.raw_response;
      }
      // Try extractText utility for the normalized response
      if (data.response) {
        const text = extractText(data.response);
        if (text) return text;
        // Try result fields directly
        const result = data.response.result;
        if (result) {
          if (typeof result === 'string') return result;
          if (result.raw_text && typeof result.raw_text === 'string')
            return result.raw_text;
          if (result.response && typeof result.response === 'string')
            return result.response;
          // Try to get any string value from the result object
          const keys = Object.keys(result);
          for (const key of keys) {
            if (typeof result[key] === 'string' && result[key].length > 0) {
              return result[key];
            }
          }
        }
      }
      return 'I received your message but could not parse the response. Please try again.';
    },
    []
  );

  const sendMessage = useCallback(
    async (messageText: string) => {
      const text = messageText.trim();
      if (!text || isLoading) return;

      let currentConvId = activeConversationId;
      let currentConversations = conversations;

      // If no active conversation, create one
      if (!currentConvId) {
        const newConv = createNewConversation();
        currentConversations = [newConv, ...currentConversations];
        currentConvId = newConv.id;
        setConversations(currentConversations);
        setActiveConversationId(currentConvId);
      }

      const now = Date.now();
      const userMessage: Message = {
        id: generateId(),
        role: 'user',
        content: text,
        timestamp: now,
      };

      // Update conversation with user message
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== currentConvId) return c;
          const existingMessages = Array.isArray(c.messages)
            ? c.messages
            : [];
          const isFirstMessage = existingMessages.length === 0;
          return {
            ...c,
            title: isFirstMessage ? generateTitle(text) : c.title,
            messages: [...existingMessages, userMessage],
            updatedAt: now,
          };
        })
      );

      setInputValue('');
      setIsLoading(true);

      // Get session ID for this conversation
      const conv = currentConversations.find(
        (c) => c.id === currentConvId
      );
      const sessionId = conv?.sessionId || generateUUID();

      try {
        const data = await callAIAgent(text, AGENT_ID, {
          session_id: sessionId,
        });

        let responseText: string;

        if (data.success) {
          responseText = extractResponseText(data);
        } else {
          responseText =
            data.error ||
            data.response?.message ||
            'Sorry, I encountered an error. Please try again.';
        }

        const assistantMessage: Message = {
          id: generateId(),
          role: 'assistant',
          content: responseText,
          timestamp: Date.now(),
        };

        setConversations((prev) =>
          prev.map((c) => {
            if (c.id !== currentConvId) return c;
            const existingMessages = Array.isArray(c.messages)
              ? c.messages
              : [];
            return {
              ...c,
              messages: [...existingMessages, assistantMessage],
              updatedAt: Date.now(),
            };
          })
        );
      } catch (error) {
        const errorMessage: Message = {
          id: generateId(),
          role: 'assistant',
          content:
            'Sorry, something went wrong while processing your request. Please try again.',
          timestamp: Date.now(),
        };

        setConversations((prev) =>
          prev.map((c) => {
            if (c.id !== currentConvId) return c;
            const existingMessages = Array.isArray(c.messages)
              ? c.messages
              : [];
            return {
              ...c,
              messages: [...existingMessages, errorMessage],
              updatedAt: Date.now(),
            };
          })
        );
      } finally {
        setIsLoading(false);
      }
    },
    [
      activeConversationId,
      conversations,
      createNewConversation,
      extractResponseText,
      isLoading,
    ]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage(inputValue);
      }
    },
    [inputValue, sendMessage]
  );

  const handleStarterSelect = useCallback(
    (prompt: string) => {
      sendMessage(prompt);
    },
    [sendMessage]
  );

  // ── Sorted conversations ─────────────────────────────────────
  const sortedConversations = useMemo(() => {
    const list = Array.isArray(conversations) ? conversations : [];
    return [...list].sort((a, b) => b.updatedAt - a.updatedAt);
  }, [conversations]);

  // ── Don't render until hydrated to avoid mismatch ─────────────
  if (!hydrated) {
    return (
      <div
        className="h-screen w-screen flex items-center justify-center"
        style={{
          background:
            'linear-gradient(135deg, hsl(160 40% 94%) 0%, hsl(180 35% 93%) 30%, hsl(160 35% 95%) 60%, hsl(140 40% 94%) 100%)',
        }}
      >
        <div className="flex gap-2 items-center">
          <span
            className="w-3 h-3 rounded-full animate-bounce"
            style={{
              background: 'hsl(160 85% 35%)',
              animationDelay: '0ms',
            }}
          />
          <span
            className="w-3 h-3 rounded-full animate-bounce"
            style={{
              background: 'hsl(160 85% 35%)',
              animationDelay: '150ms',
            }}
          />
          <span
            className="w-3 h-3 rounded-full animate-bounce"
            style={{
              background: 'hsl(160 85% 35%)',
              animationDelay: '300ms',
            }}
          />
        </div>
      </div>
    );
  }

  // ── Render ────────────────────────────────────────────────────
  return (
    <div
      className="h-screen w-screen flex overflow-hidden font-sans"
      style={{
        background:
          'linear-gradient(135deg, hsl(160 40% 94%) 0%, hsl(180 35% 93%) 30%, hsl(160 35% 95%) 60%, hsl(140 40% 94%) 100%)',
        letterSpacing: '-0.01em',
        lineHeight: '1.55',
      }}
    >
      {/* ── Mobile Sidebar Overlay ────────────────────────────── */}
      {isMobile && sidebarOpen && (
        <div
          className="fixed inset-0 z-40"
          style={{ background: 'rgba(0,0,0,0.3)' }}
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* ── Sidebar ──────────────────────────────────────────── */}
      <aside
        className={`
          flex flex-col h-full z-50 transition-all duration-300 ease-in-out
          ${isMobile ? 'fixed left-0 top-0' : 'relative'}
          ${sidebarOpen ? 'w-72' : isMobile ? 'w-0' : 'w-0'}
        `}
        style={{
          background: 'hsl(160 35% 97%)',
          borderRight: sidebarOpen ? '1px solid hsl(160 28% 90%)' : 'none',
          overflow: 'hidden',
          minWidth: sidebarOpen ? (isMobile ? '288px' : '288px') : '0px',
        }}
      >
        {/* Sidebar Header */}
        <div
          className="flex items-center justify-between px-4 py-4 flex-shrink-0"
          style={{ borderBottom: '1px solid hsl(160 28% 90%)' }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center"
              style={{
                background:
                  'linear-gradient(135deg, hsl(160 85% 35%), hsl(160 70% 45%))',
              }}
            >
              <HiOutlineSparkles className="w-4 h-4 text-white" />
            </div>
            <span
              className="text-sm font-semibold"
              style={{ color: 'hsl(160 35% 8%)' }}
            >
              Conversations
            </span>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors duration-150"
            style={{ color: 'hsl(160 25% 40%)' }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'hsl(160 30% 92%)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent';
            }}
            aria-label="Close sidebar"
          >
            <FiChevronLeft className="w-4 h-4" />
          </button>
        </div>

        {/* New Chat Button */}
        <div className="px-3 py-3 flex-shrink-0">
          <button
            onClick={handleNewChat}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-200"
            style={{
              background: 'hsl(160 85% 35%)',
              color: 'white',
              boxShadow: '0 2px 8px hsla(160, 85%, 35%, 0.25)',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'hsl(160 85% 30%)';
              e.currentTarget.style.boxShadow =
                '0 4px 12px hsla(160, 85%, 35%, 0.35)';
              e.currentTarget.style.transform = 'translateY(-1px)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'hsl(160 85% 35%)';
              e.currentTarget.style.boxShadow =
                '0 2px 8px hsla(160, 85%, 35%, 0.25)';
              e.currentTarget.style.transform = 'translateY(0)';
            }}
          >
            <FiPlus className="w-4 h-4" />
            New Chat
          </button>
        </div>

        {/* Conversation List */}
        <div className="flex-1 overflow-y-auto px-3 pb-3">
          {sortedConversations.length === 0 ? (
            <div className="text-center py-12 px-4">
              <FiMessageCircle
                className="w-10 h-10 mx-auto mb-3"
                style={{ color: 'hsl(160 25% 82%)' }}
              />
              <p
                className="text-sm"
                style={{ color: 'hsl(160 25% 55%)' }}
              >
                No conversations yet
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-1">
              {sortedConversations.map((conv) => {
                const isActive = conv.id === activeConversationId;
                const msgCount = Array.isArray(conv.messages)
                  ? conv.messages.length
                  : 0;
                return (
                  <button
                    key={conv.id}
                    onClick={() => handleSelectConversation(conv.id)}
                    className="w-full text-left px-3 py-2.5 rounded-xl transition-all duration-150 group relative"
                    style={{
                      background: isActive
                        ? 'hsl(160 30% 92%)'
                        : 'transparent',
                      color: isActive
                        ? 'hsl(160 35% 8%)'
                        : 'hsl(160 25% 30%)',
                      border: isActive
                        ? '1px solid hsl(160 28% 85%)'
                        : '1px solid transparent',
                    }}
                    onMouseEnter={(e) => {
                      if (!isActive) {
                        e.currentTarget.style.background =
                          'hsl(160 30% 94%)';
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (!isActive) {
                        e.currentTarget.style.background = 'transparent';
                      }
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">
                          {conv.title}
                        </p>
                        <div className="flex items-center gap-2 mt-0.5">
                          <FiClock
                            className="w-3 h-3 flex-shrink-0"
                            style={{ color: 'hsl(160 25% 55%)' }}
                          />
                          <span
                            className="text-xs"
                            style={{ color: 'hsl(160 25% 55%)' }}
                          >
                            {formatRelativeTime(conv.updatedAt)}
                          </span>
                          <span
                            className="text-xs"
                            style={{ color: 'hsl(160 25% 65%)' }}
                          >
                            {msgCount} msg{msgCount !== 1 ? 's' : ''}
                          </span>
                        </div>
                      </div>
                      <button
                        onClick={(e) =>
                          handleDeleteConversation(conv.id, e)
                        }
                        className="opacity-0 group-hover:opacity-100 flex-shrink-0 w-7 h-7 rounded-lg flex items-center justify-center transition-all duration-150"
                        style={{ color: 'hsl(0 84% 60%)' }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.background =
                            'hsl(0 84% 95%)';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.background = 'transparent';
                        }}
                        aria-label="Delete conversation"
                      >
                        <FiTrash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </aside>

      {/* ── Main Area ────────────────────────────────────────── */}
      <main className="flex-1 flex flex-col h-full min-w-0">
        {/* ── Header ─────────────────────────────────────────── */}
        <header
          className="flex items-center justify-between px-4 py-3 flex-shrink-0"
          style={{
            background: 'rgba(255,255,255,0.75)',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
            borderBottom: '1px solid hsl(160 28% 88%)',
          }}
        >
          <div className="flex items-center gap-3">
            {!sidebarOpen && (
              <button
                onClick={() => setSidebarOpen(true)}
                className="w-9 h-9 rounded-xl flex items-center justify-center transition-colors duration-150"
                style={{
                  color: 'hsl(160 25% 40%)',
                  border: '1px solid hsl(160 28% 88%)',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = 'hsl(160 30% 93%)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'transparent';
                }}
                aria-label="Open sidebar"
              >
                <FiMenu className="w-4 h-4" />
              </button>
            )}
            <div className="flex items-center gap-2.5">
              <div
                className="w-8 h-8 rounded-lg flex items-center justify-center"
                style={{
                  background:
                    'linear-gradient(135deg, hsl(160 85% 35%), hsl(160 70% 45%))',
                  boxShadow: '0 2px 6px hsla(160, 85%, 35%, 0.2)',
                }}
              >
                <HiOutlineChatBubbleLeftRight className="w-4 h-4 text-white" />
              </div>
              <div>
                <h1
                  className="text-base font-semibold leading-tight"
                  style={{ color: 'hsl(160 35% 8%)' }}
                >
                  Chatbot Agent
                </h1>
                {activeConversation &&
                  activeConversation.title !== 'New Chat' && (
                    <p
                      className="text-xs truncate max-w-[200px] sm:max-w-[300px]"
                      style={{ color: 'hsl(160 25% 50%)' }}
                    >
                      {activeConversation.title}
                    </p>
                  )}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleNewChat}
              className="w-9 h-9 rounded-xl flex items-center justify-center transition-colors duration-150"
              style={{
                color: 'hsl(160 85% 35%)',
                border: '1px solid hsl(160 28% 88%)',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = 'hsl(160 30% 93%)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'transparent';
              }}
              aria-label="New chat"
            >
              <FiPlus className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* ── Messages Area ──────────────────────────────────── */}
        <div
          ref={messagesContainerRef}
          className="flex-1 overflow-y-auto"
          style={{ scrollBehavior: 'smooth' }}
        >
          {messages.length === 0 && !isLoading ? (
            <StarterPrompts onSelect={handleStarterSelect} />
          ) : (
            <div className="max-w-3xl mx-auto px-4 py-6 space-y-1">
              {messages.map((msg) => (
                <div key={msg.id}>
                  {msg.role === 'user' ? (
                    /* ── User Message ─────────────────────────── */
                    <div className="flex justify-end mb-4">
                      <div className="max-w-[80%] sm:max-w-[70%]">
                        <div
                          className="px-4 py-3 rounded-2xl rounded-br-md"
                          style={{
                            background:
                              'linear-gradient(135deg, hsl(160 85% 35%), hsl(160 75% 40%))',
                            color: 'white',
                            boxShadow:
                              '0 2px 12px hsla(160, 85%, 35%, 0.2)',
                          }}
                        >
                          <p
                            className="text-sm whitespace-pre-wrap break-words"
                            style={{ lineHeight: '1.55' }}
                          >
                            {msg.content}
                          </p>
                        </div>
                        <p
                          className="text-xs mt-1 text-right px-1"
                          style={{ color: 'hsl(160 25% 55%)' }}
                        >
                          {formatMessageTime(msg.timestamp)}
                        </p>
                      </div>
                    </div>
                  ) : (
                    /* ── Assistant Message ────────────────────── */
                    <div className="flex items-start gap-3 mb-4">
                      <div
                        className="flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center mt-0.5"
                        style={{
                          background:
                            'linear-gradient(135deg, hsl(160 85% 35%), hsl(160 70% 45%))',
                          boxShadow:
                            '0 2px 8px hsla(160, 85%, 35%, 0.2)',
                        }}
                      >
                        <HiOutlineSparkles className="w-4 h-4 text-white" />
                      </div>
                      <div className="max-w-[80%] sm:max-w-[75%]">
                        <div
                          className="px-4 py-3 rounded-2xl rounded-tl-md"
                          style={{
                            background: 'rgba(255,255,255,0.75)',
                            backdropFilter: 'blur(16px)',
                            WebkitBackdropFilter: 'blur(16px)',
                            border:
                              '1px solid rgba(255,255,255,0.18)',
                            boxShadow:
                              '0 4px 16px rgba(0,0,0,0.06)',
                            color: 'hsl(160 35% 8%)',
                          }}
                        >
                          <p
                            className="text-sm whitespace-pre-wrap break-words"
                            style={{ lineHeight: '1.55' }}
                          >
                            {msg.content}
                          </p>
                        </div>
                        <p
                          className="text-xs mt-1 px-1"
                          style={{ color: 'hsl(160 25% 55%)' }}
                        >
                          {formatMessageTime(msg.timestamp)}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              ))}

              {/* ── Typing Indicator ───────────────────────── */}
              {isLoading && <TypingIndicator />}

              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* ── Input Bar ──────────────────────────────────────── */}
        <div
          className="flex-shrink-0 px-4 pb-4 pt-2"
          style={{
            background:
              'linear-gradient(to top, hsl(160 35% 96%) 60%, transparent)',
          }}
        >
          <div className="max-w-3xl mx-auto">
            <div
              className="flex items-end gap-2 px-4 py-3 rounded-2xl"
              style={{
                background: 'rgba(255,255,255,0.85)',
                backdropFilter: 'blur(16px)',
                WebkitBackdropFilter: 'blur(16px)',
                border: '1px solid hsl(160 28% 88%)',
                boxShadow:
                  '0 4px 20px rgba(0,0,0,0.06), 0 1px 4px rgba(0,0,0,0.04)',
                transition: 'border-color 0.2s, box-shadow 0.2s',
              }}
            >
              <textarea
                ref={textareaRef}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={handleKeyDown}
                onFocus={(e) => {
                  const parent = e.currentTarget.parentElement;
                  if (parent) {
                    parent.style.borderColor = 'hsl(160 85% 35%)';
                    parent.style.boxShadow =
                      '0 4px 20px rgba(0,0,0,0.06), 0 0 0 3px hsla(160, 85%, 35%, 0.1)';
                  }
                }}
                onBlur={(e) => {
                  const parent = e.currentTarget.parentElement;
                  if (parent) {
                    parent.style.borderColor = 'hsl(160 28% 88%)';
                    parent.style.boxShadow =
                      '0 4px 20px rgba(0,0,0,0.06), 0 1px 4px rgba(0,0,0,0.04)';
                  }
                }}
                placeholder="Type your message..."
                rows={1}
                disabled={isLoading}
                className="flex-1 resize-none bg-transparent border-none outline-none text-sm placeholder-opacity-50"
                style={{
                  color: 'hsl(160 35% 8%)',
                  lineHeight: '1.55',
                  maxHeight: `${4 * 24}px`,
                  minHeight: '24px',
                }}
              />
              <button
                onClick={() => sendMessage(inputValue)}
                disabled={!inputValue.trim() || isLoading}
                className="flex-shrink-0 w-9 h-9 rounded-xl flex items-center justify-center transition-all duration-200"
                style={{
                  background:
                    inputValue.trim() && !isLoading
                      ? 'hsl(160 85% 35%)'
                      : 'hsl(160 25% 90%)',
                  color:
                    inputValue.trim() && !isLoading
                      ? 'white'
                      : 'hsl(160 25% 60%)',
                  cursor:
                    inputValue.trim() && !isLoading
                      ? 'pointer'
                      : 'not-allowed',
                  boxShadow:
                    inputValue.trim() && !isLoading
                      ? '0 2px 8px hsla(160, 85%, 35%, 0.3)'
                      : 'none',
                }}
                onMouseEnter={(e) => {
                  if (inputValue.trim() && !isLoading) {
                    e.currentTarget.style.background = 'hsl(160 85% 30%)';
                    e.currentTarget.style.transform = 'scale(1.05)';
                  }
                }}
                onMouseLeave={(e) => {
                  if (inputValue.trim() && !isLoading) {
                    e.currentTarget.style.background = 'hsl(160 85% 35%)';
                    e.currentTarget.style.transform = 'scale(1)';
                  }
                }}
                aria-label="Send message"
              >
                <FiSend className="w-4 h-4" />
              </button>
            </div>
            <p
              className="text-center text-xs mt-2"
              style={{ color: 'hsl(160 25% 60%)' }}
            >
              Press Enter to send, Shift+Enter for new line
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
