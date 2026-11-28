import { MessageCircle } from 'lucide-react';
import type { Dictionary } from '@/lib/i18n';
import { SocialContactList } from '@/components/social/social-links';
import { IconChip } from '@/components/ui/icon-chip';
import { Container } from '@/components/ui/primitives';

export function ContactSection({ t }: { t: Dictionary }) {
  return (
    <section id="contact" aria-labelledby="contact-title" className="scroll-mt-20 border-t border-line py-16 md:py-20">
      <Container className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr]">
        <div>
          <IconChip Icon={MessageCircle} />
          <h2 id="contact-title" className="mt-5 text-3xl font-semibold">
            {t.contact.title}
          </h2>
          <p className="mt-4 max-w-[48ch] text-mist">{t.contact.body}</p>
        </div>
        <SocialContactList t={t} />
      </Container>
    </section>
  );
}
