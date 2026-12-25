import { TemplateGallery } from '../templates/TemplateGallery.tsx';
import { RecentWorks } from './RecentWorks.tsx';
import { StartBox } from './StartBox.tsx';

/** Where everybody arrives: write an idea, open a recent post, or start from a template. */
export function StartPage() {
  return (
    <main data-testid="start-page" className="min-h-0 flex-1 overflow-y-auto bg-background">
      <div className="mx-auto max-w-6xl px-6 pb-16">
        <div className="mx-auto max-w-2xl pt-16 pb-14">
          <h1 className="pb-6 text-center font-heading text-3xl font-semibold tracking-tight text-balance">What do you want to post today?</h1>
          <StartBox />
        </div>
        <RecentWorks />
        <section aria-labelledby="start-templates">
          <h2 id="start-templates" className="pb-3 font-heading text-lg font-semibold">Templates</h2>
          <TemplateGallery wide />
        </section>
      </div>
    </main>
  );
}
