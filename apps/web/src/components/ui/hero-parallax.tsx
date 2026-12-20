import { motion, useScroll, useSpring, useTransform, type MotionValue } from 'motion/react';
import { useRef, type ReactNode } from 'react';

/**
 * Hero Parallax, adapted from Aceternity UI. Three rows of cards tilt in and slide sideways as the
 * page scrolls. Changes from the source: the header takes RelayTrain's own content as children,
 * cards are smaller on phones and show a caption on hover, and the header sits above the cards so
 * its buttons stay clickable.
 */
export type ParallaxCard = {
  title: string;
  caption: string;
  link: string;
  thumbnail: string;
  /** 'screen' fills the card from the top left; 'panel' shows a UI panel whole, centred. */
  fit?: 'screen' | 'panel';
};

export const HeroParallax = ({
  products,
  children,
}: {
  products: ParallaxCard[];
  children: ReactNode;
}) => {
  const firstRow = products.slice(0, 5);
  const secondRow = products.slice(5, 10);
  const thirdRow = products.slice(10, 15);
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start start', 'end start'],
  });

  const springConfig = { stiffness: 300, damping: 30, bounce: 100 };
  const useRange = (to: [number, number], at: [number, number] = [0, 0.2]) =>
    useTransform(scrollYProgress, at, to);

  const translateX = useSpring(useRange([0, 1000], [0, 1]), springConfig);
  const translateXReverse = useSpring(useRange([0, -1000], [0, 1]), springConfig);
  const rotateX = useSpring(useRange([15, 0]), springConfig);
  const opacity = useSpring(useRange([0.2, 1]), springConfig);
  const rotateZ = useSpring(useRange([20, 0]), springConfig);
  const translateY = useSpring(useTransform(scrollYProgress, [0, 0.2], [-700, 500]), springConfig);
  return (
    <div
      ref={ref}
      className="relative flex h-[300vh] flex-col self-auto overflow-hidden py-40 antialiased [perspective:1000px] [transform-style:preserve-3d]"
    >
      <Header>{children}</Header>
      <motion.div
        style={{ rotateX, rotateZ, translateY, opacity }}
        className="[mask-image:linear-gradient(to_right,transparent,black_10%,black_90%,transparent)]"
      >
        <motion.div className="mb-10 flex flex-row-reverse space-x-10 space-x-reverse md:mb-20 md:space-x-20">
          {firstRow.map((product) => (
            <ProductCard product={product} translate={translateX} key={product.title} />
          ))}
        </motion.div>
        <motion.div className="mb-10 flex flex-row space-x-10 md:mb-20 md:space-x-20">
          {secondRow.map((product) => (
            <ProductCard product={product} translate={translateXReverse} key={product.title} />
          ))}
        </motion.div>
        <motion.div className="flex flex-row-reverse space-x-10 space-x-reverse md:space-x-20">
          {thirdRow.map((product) => (
            <ProductCard product={product} translate={translateX} key={product.title} />
          ))}
        </motion.div>
      </motion.div>
    </div>
  );
};

export const Header = ({ children }: { children: ReactNode }) => {
  return (
    <div className="relative top-0 left-0 z-20 mx-auto w-full max-w-7xl px-4 py-12 md:py-32 lg:px-10">
      {children}
    </div>
  );
};

export const ProductCard = ({
  product,
  translate,
}: {
  product: ParallaxCard;
  translate?: MotionValue<number>;
}) => {
  return (
    <motion.div
      style={{ x: translate }}
      whileHover={{ y: -20 }}
      key={product.title}
      className="group/product relative h-60 w-[19rem] shrink-0 overflow-hidden rounded-2xl bg-gradient-to-b from-[#1c2738] to-[#131c2b] shadow-[0_30px_60px_-30px_rgb(0_0_0/0.8)] ring-1 ring-white/10 md:h-96 md:w-[30rem]"
    >
      <a href={product.link} className="block group-hover/product:shadow-2xl">
        <img
          src={product.thumbnail}
          height="600"
          width="600"
          loading="lazy"
          className={
            product.fit === 'panel'
              ? 'absolute inset-0 h-full w-full object-contain p-5 md:p-7'
              : 'absolute inset-0 h-full w-full object-cover object-left-top'
          }
          alt={product.title}
        />
      </a>
      <div className="pointer-events-none absolute inset-0 h-full w-full bg-gradient-to-t from-black/90 via-black/40 to-transparent opacity-0 transition-opacity duration-300 group-hover/product:opacity-100" />
      <div className="pointer-events-none absolute right-4 bottom-4 left-4 translate-y-2 opacity-0 transition duration-300 group-hover/product:translate-y-0 group-hover/product:opacity-100">
        <h2 className="text-lg font-semibold text-white">{product.title}</h2>
        <p className="mt-1 text-sm leading-snug text-white/75">{product.caption}</p>
      </div>
    </motion.div>
  );
};
