import { motion } from 'framer-motion';

export const staggerItem = { hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] } } };

/** Grid/list whose direct <motion.*> children (variants=staggerItem) enter one after another. */
export default function Stagger({ as = 'div', className, children, delay = 0.05, ...rest }) {
  const Comp = motion[as];
  return (
    <Comp className={className} initial="hidden" animate="show" variants={{ hidden: {}, show: { transition: { staggerChildren: delay } } }} {...rest}>
      {children}
    </Comp>
  );
}
