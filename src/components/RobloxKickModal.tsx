import React from 'react';
import { soundEngine } from '../audio/soundEngine';
import { useBackHandler } from '../platform/device';

export interface RobloxKickModalProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * Playful Roblox "Disconnected / Error Code: 267" easter egg modal triggered
 * by clicking the Ineffable Interactive studio logo 7 times rapidly.
 */
export const RobloxKickModal: React.FC<RobloxKickModalProps> = ({ isOpen, onClose }) => {
  useBackHandler(isOpen, onClose, 45);

  if (!isOpen) return null;

  const handleAction = () => {
    soundEngine.play('uiClick');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/75 backdrop-blur-[2px] p-3"
      role="dialog"
      aria-modal="true"
      aria-labelledby="roblox-kick-title"
      data-testid="roblox-kick-modal"
      onClick={handleAction}
    >
      <div
        className="w-full max-w-[356px] rounded-[10px] bg-[#393b3d] border border-[#525558] shadow-2xl text-[#f2f4f5] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 pt-4 pb-3 border-b border-[#525558]/80 text-center">
          <h2
            id="roblox-kick-title"
            className="text-lg font-bold tracking-tight text-white"
          >
            Disconnected
          </h2>
        </div>

        <div className="px-5 py-5 text-center space-y-2.5 text-[13.5px] leading-relaxed text-[#d7dbdf]">
          <p>You were kicked from this experience:</p>
          <p className="font-semibold text-white">Too much curiosity detected.</p>
          <p className="text-xs font-mono text-[#aeb4ba]">(Error Code: 267)</p>
        </div>

        <div className="px-4 pb-4 pt-1 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleAction}
            data-testid="roblox-kick-leave-btn"
            className="h-9 rounded-[6px] border border-[#72767b] bg-[#2d3033] hover:bg-[#3f4246] text-xs font-semibold text-[#e6e9ec] transition-colors"
          >
            Leave
          </button>
          <button
            type="button"
            onClick={handleAction}
            data-testid="roblox-kick-reconnect-btn"
            className="h-9 rounded-[6px] bg-white hover:bg-[#e9ecef] text-xs font-bold text-[#1f2123] transition-colors"
          >
            Reconnect
          </button>
        </div>
      </div>
    </div>
  );
};
