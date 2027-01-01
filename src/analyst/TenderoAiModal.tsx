import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  MessageCircle,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import {
  createTenderoAiEngine,
  getCoachQuestionsForVertical,
  type AiAction,
  type AiMessage,
  type StoreContextData,
} from './tenderoAiEngine';
import { openWhatsapp } from '../utils/whatsapp';

interface TenderoAiModalProps {
  isOpen: boolean;
  onClose: () => void;
  context: StoreContextData;
}

function renderRichLine(line: string, key: number) {
  if (line === '---') {
    return <hr key={key} style={{ border: 'none', borderTop: '1px dashed var(--border-strong)', margin: '6px 0' }} />;
  }
  if (!line.trim()) {
    return <div key={key} style={{ height: 6 }} />;
  }
  const parts = line.split(/(\*[^*]+\*)/g);
  return (
    <p key={key} style={{ margin: '0 0 4px', lineHeight: 1.48 }}>
      {parts.map((part, idx) => {
        if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
          return <strong key={idx}>{part.slice(1, -1)}</strong>;
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </p>
  );
}

export const TenderoAiModal: React.FC<TenderoAiModalProps> = ({
  isOpen,
  onClose,
  context,
}) => {
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [input, setInput] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [coachAnswers, setCoachAnswers] = useState<('high' | 'mid' | 'low')[] | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const engine = useMemo(() => createTenderoAiEngine(context), [context]);
  const coachQuestions = useMemo(
    () => getCoachQuestionsForVertical(context.tienda.rubro),
    [context.tienda.rubro]
  );

  useEffect(() => {
    setCoachAnswers(null);
    setMessages([]);
  }, [context.tienda.rubro]);

  useEffect(() => {
    if (isOpen && messages.length === 0) {
      setMessages([engine.buildWelcome()]);
    }
  }, [isOpen, messages.length, engine]);

  useEffect(() => {
    if (isOpen) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  if (!isOpen) return null;

  function resetChat() {
    setCoachAnswers(null);
    setMessages([engine.buildWelcome()]);
  }

  function handlePreset(presetId: string, label: string) {
    const userMsg: AiMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      lines: [label],
    };
    let reply: AiMessage;
    if (presetId === 'radiografia') reply = engine.buildRadiografia();
    else if (presetId === 'cobro_fiados') reply = engine.buildCobroFiados();
    else if (presetId === 'pedido_proveedor') reply = engine.buildPedidoProveedor();
    else if (presetId === 'promos_wa') reply = engine.buildPromosWhatsapp();
    else if (presetId === 'cierre_caja') reply = engine.buildCierreCaja();
    else if (presetId === 'coach_360') {
      setCoachAnswers([]);
      reply = engine.buildCoachQuestion(0);
    } else {
      reply = engine.buildRadiografia();
    }
    setMessages((prev) => [...prev, userMsg, reply]);
  }

  function handleAction(action: AiAction) {
    if (action.type === 'whatsapp' && action.whatsappUrl) {
      window.open(action.whatsappUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    if (action.type === 'preset' && action.presetId) {
      handlePreset(action.presetId, action.label);
      return;
    }
    if (action.type === 'coach_answer' && action.coachValue) {
      const current = coachAnswers || [];
      const stepIdx = current.length;
      const q = coachQuestions[stepIdx];
      if (!q) return;
      const nextAnswers = [...current, action.coachValue];
      const userMsg: AiMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        lines: [action.label],
      };

      const feedback =
        action.coachValue === 'high'
          ? q.tipHigh
          : action.coachValue === 'mid'
          ? q.tipMid
          : q.tipLow;

      if (nextAnswers.length < coachQuestions.length) {
        setCoachAnswers(nextAnswers);
        const nextQ = engine.buildCoachQuestion(nextAnswers.length, feedback);
        setMessages((prev) => [...prev, userMsg, nextQ]);
      } else {
        setCoachAnswers(null);
        const finalMsg = engine.buildCoachSummary(nextAnswers);
        setMessages((prev) => [...prev, userMsg, finalMsg]);
      }
    }
  }

  function handleSend(e: React.FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text) return;
    setInput('');
    const userMsg: AiMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      lines: [text],
    };
    const reply = engine.answerFreeText(text);
    setMessages((prev) => [...prev, userMsg, reply]);
  }

  function handleCopy(msgId: string, text: string) {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(msgId);
    setTimeout(() => setCopiedId(null), 2000);
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="ai-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="ai-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="ai-avatar">
              <Sparkles size={18} />
            </div>
            <div>
              <h3 className="modal-title" style={{ color: '#fff', fontSize: '1rem' }}>
                Coach IA APPTIENDO
              </h3>
              <div style={{ fontSize: '0.74rem', color: 'rgba(255,255,255,0.82)' }}>
                Plan Top · Conectado en vivo con tu negocio
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="ai-header-btn"
              onClick={resetChat}
              title="Reiniciar conversación"
              aria-label="Reiniciar conversación"
            >
              <RotateCcw size={15} />
            </button>
            <button
              type="button"
              className="ai-header-btn"
              onClick={onClose}
              aria-label="Cerrar asistente"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="ai-chat-body">
          {messages.map((msg) => (
            <div key={msg.id} className={`ai-msg-row ${msg.role}`}>
              {msg.role === 'ai' && (
                <div className="ai-msg-icon" aria-hidden="true">
                  <Bot size={15} />
                </div>
              )}
              <div className={`ai-bubble ${msg.role}`}>
                {msg.title && <div className="ai-bubble-title">{msg.title}</div>}
                <div className="ai-bubble-text">
                  {msg.lines.map((line, i) => renderRichLine(line, i))}
                </div>

                {msg.actions && msg.actions.length > 0 && (
                  <div className="ai-action-row">
                    {msg.actions.map((act, idx) => (
                      <button
                        key={`${msg.id}-a-${idx}`}
                        type="button"
                        className={`ai-chip-btn tone-${act.tone || 'secondary'}`}
                        onClick={() => handleAction(act)}
                      >
                        {act.type === 'whatsapp' && <MessageCircle size={13} />}
                        {act.label}
                      </button>
                    ))}
                  </div>
                )}

                {(msg.copyText || msg.whatsappShareText) && (
                  <div className="ai-bubble-tools">
                    {msg.copyText && (
                      <button
                        type="button"
                        className="ai-tool-btn"
                        onClick={() => handleCopy(msg.id, msg.copyText!)}
                      >
                        {copiedId === msg.id ? <Check size={13} /> : <Copy size={13} />}
                        {copiedId === msg.id ? 'Copiado' : 'Copiar texto'}
                      </button>
                    )}
                    {msg.whatsappShareText && (
                      <button
                        type="button"
                        className="ai-tool-btn wa"
                        onClick={() => openWhatsapp('', msg.whatsappShareText!)}
                      >
                        <MessageCircle size={13} />
                        Enviar por WhatsApp
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>

        <div className="ai-quick-strip">
          {[
            { id: 'radiografia', label: 'Radiografía hoy' },
            ...(context.tienda.rubro === 'comidas_rapidas' ||
            context.tienda.rubro === 'restaurante'
              ? []
              : [
                  {
                    id: 'cobro_fiados',
                    label:
                      context.tienda.rubro === 'moda'
                        ? 'Cobrar Separes'
                        : 'Cobrar fiados',
                  },
                ]),
            { id: 'pedido_proveedor', label: 'Pedido proveedor' },
            { id: 'promos_wa', label: 'Promo WhatsApp' },
            { id: 'cierre_caja', label: 'Cierre de caja' },
          ].map((q) => (
            <button
              key={q.id}
              type="button"
              className="chip"
              style={{ fontSize: '0.74rem', padding: '5px 10px' }}
              onClick={() => handlePreset(q.id, q.label)}
            >
              {q.label}
            </button>
          ))}
        </div>

        <form className="ai-input-bar" onSubmit={handleSend}>
          <input
            type="text"
            className="input"
            placeholder={
              context.tienda.rubro === 'comidas_rapidas' ||
              context.tienda.rubro === 'restaurante'
                ? 'Pregúntale a tu Coach (ej: promo de combos, insumos bajos, cierre de caja)...'
                : context.tienda.rubro === 'moda'
                ? 'Pregúntale a tu Coach (ej: separes pendientes, promo de pijamas, pedido proveedor)...'
                : 'Pregúntale a tu Coach (ej: quién me debe más, promo de arroz, cierre de caja)...'
            }
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
          <button type="submit" className="btn btn-primary" aria-label="Enviar">
            <Send size={16} />
          </button>
        </form>
      </div>
    </div>
  );
};
