import React, { createContext, useContext, useState, useEffect } from 'react';
import type { ReactNode } from 'react';
import type { HardwareInfo } from '../types';
import { detectHardware } from '../services/hardware';


interface HardwareContextType {
  hardware: HardwareInfo | null;
  isDetecting: boolean;
  detect: () => Promise<void>;
}

const HardwareContext = createContext<HardwareContextType | undefined>(undefined);

export const HardwareProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [hardware, setHardware] = useState<HardwareInfo | null>(null);
  const [isDetecting, setIsDetecting] = useState<boolean>(true);

  const detect = async () => {
    setIsDetecting(true);
    try {
      const info = await detectHardware();
      setHardware(info);
    } catch (e) {
      console.error('Hardware detection context error:', e);
    } finally {
      setIsDetecting(false);
    }
  };

  useEffect(() => {
    detect();
  }, []);

  return (
    <HardwareContext.Provider value={{ hardware, isDetecting, detect }}>
      {children}
    </HardwareContext.Provider>
  );
};

export const useHardware = () => {
  const context = useContext(HardwareContext);
  if (!context) {
    throw new Error('useHardware must be used within a HardwareProvider');
  }
  return context;
};
