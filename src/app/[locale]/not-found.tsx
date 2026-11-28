import Link from 'next/link';
import { buttonClasses, Container } from '@/components/ui/primitives';

export default function NotFound() {
  return (
    <Container className="py-24 text-center">
      <p className="tabular font-display text-6xl font-bold text-hex">404</p>
      <h1 className="mt-4 text-2xl font-semibold">No encontramos esta página / Page not found</h1>
      <Link href="/" className={buttonClasses('secondary', 'mt-8')}>
        Hexed Coaching
      </Link>
    </Container>
  );
}
