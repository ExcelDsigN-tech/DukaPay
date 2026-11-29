"use client";

import { Volume2, VolumeX, Sparkles } from "lucide-react";
import { useGamificationStore } from "@/app/stores/useGamificationStore";
import { useSoundEffect } from "@/app/utils/soundManager";
import { useEffect } from "react";

interface GamificationSettingsProps {
  className?: string;
}

export function GamificationSettings({ className }: GamificationSettingsProps) {
  const soundEnabled = useGamificationStore((state) => state.soundEnabled);
  const animationsEnabled = useGamificationStore((state) => state.animationsEnabled);
  const soundVolume = useGamificationStore((state) => state.soundVolume);
  const toggleSound = useGamificationStore((state) => state.toggleSound);
  const toggleAnimations = useGamificationStore((state) => state.toggleAnimations);
  const setSoundVolume = useGamificationStore((state) => state.setSoundVolume);

  const sound = useSoundEffect();

  // Sync sound manager with store
  useEffect(() => {
    sound.setEnabled(soundEnabled);
    sound.setVolume(soundVolume);
  }, [soundEnabled, soundVolume, sound]);

  const handleToggleSound = () => {
    toggleSound();
    if (!soundEnabled) {
      // Play a test sound when enabling
      setTimeout(() => sound.play("success"), 100);
    }
  };

  const handleToggleAnimations = () => {
    toggleAnimations();
    if (soundEnabled) {
      sound.play("click");
    }
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newVolume = parseFloat(e.target.value);
    setSoundVolume(newVolume);
    // Play a test sound at the new volume
    if (soundEnabled) {
      sound.play("xpGain");
    }
  };

  const switchClass = (on: boolean) =>
    `relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
      on ? "bg-primary" : "bg-line-strong"
    }`;
  const knobClass = (on: boolean) =>
    `inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
      on ? "translate-x-[1.125rem]" : "translate-x-0.5"
    }`;
  const testButton =
    "h-8 rounded-lg border border-line px-3 text-xs font-medium text-fg transition-colors hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <section className={`rounded-2xl border border-line bg-surface p-6 ${className ?? ""}`}>
      <h2 className="text-sm font-medium text-fg">Kingdom effects</h2>
      <p className="mt-1 text-sm text-fg-muted">Sounds and animations on the Kingdom page.</p>

      <div className="mt-5 divide-y divide-line">
        <div className="flex items-center justify-between gap-4 py-3">
          <div className="flex items-center gap-3">
            {soundEnabled ? (
              <Volume2 className="h-4 w-4 text-fg-muted" aria-hidden="true" />
            ) : (
              <VolumeX className="h-4 w-4 text-fg-muted" aria-hidden="true" />
            )}
            <div>
              <p className="text-sm font-medium text-fg">Sound effects</p>
              <p className="mt-0.5 text-xs text-fg-muted">
                Play sounds for achievements and actions
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={soundEnabled}
            aria-label="Sound effects"
            onClick={handleToggleSound}
            className={switchClass(soundEnabled)}
          >
            <span className={knobClass(soundEnabled)} />
          </button>
        </div>

        {soundEnabled && (
          <div className="space-y-2 py-3">
            <label htmlFor="gamification-volume" className="text-sm font-medium text-fg">
              Volume{" "}
              <span className="tabular-nums text-fg-muted">{Math.round(soundVolume * 100)}%</span>
            </label>
            <input
              id="gamification-volume"
              type="range"
              min="0"
              max="1"
              step="0.1"
              value={soundVolume}
              onChange={handleVolumeChange}
              className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-subtle accent-[var(--color-primary)]"
            />
          </div>
        )}

        <div className="flex items-center justify-between gap-4 py-3">
          <div className="flex items-center gap-3">
            <Sparkles className="h-4 w-4 text-fg-muted" aria-hidden="true" />
            <div>
              <p className="text-sm font-medium text-fg">Animations</p>
              <p className="mt-0.5 text-xs text-fg-muted">Motion for achievements and level-ups</p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={animationsEnabled}
            aria-label="Animations"
            onClick={handleToggleAnimations}
            className={switchClass(animationsEnabled)}
          >
            <span className={knobClass(animationsEnabled)} />
          </button>
        </div>

        <div className="py-3">
          <p className="text-xs text-fg-muted">Try a sound</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => sound.play("success")}
              disabled={!soundEnabled}
              className={testButton}
            >
              Success
            </button>
            <button
              type="button"
              onClick={() => sound.play("achievement")}
              disabled={!soundEnabled}
              className={testButton}
            >
              Achievement
            </button>
            <button
              type="button"
              onClick={() => sound.play("levelUp")}
              disabled={!soundEnabled}
              className={testButton}
            >
              Level up
            </button>
            <button
              type="button"
              onClick={() => sound.play("xpGain")}
              disabled={!soundEnabled}
              className={testButton}
            >
              XP gain
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
