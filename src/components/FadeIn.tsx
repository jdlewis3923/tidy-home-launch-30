import { useReveal } from '@/lib/motion';

type Direction = "up" | "down" | "left" | "right" | "none";

interface FadeInProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  direction?: Direction;
  duration?: number;
  scale?: boolean;
}

export const useFadeIn = (threshold = 0.1) => {
  const { ref, visible } = useReveal(threshold);
  return { ref, className: `tidy-reveal ${visible ? 'motion-visible' : ''}` };
};

const FadeIn = ({ children, className = "", delay = 0 }: FadeInProps) => {
  const { ref, visible } = useReveal();
  return (
    <div
      ref={ref}
      className={`tidy-reveal ${visible ? 'motion-visible' : ''} ${className}`}
      style={{ transitionDelay: `${Math.min(delay, 350)}ms` }}
    >
      {children}
    </div>
  );
};

export default FadeIn;
