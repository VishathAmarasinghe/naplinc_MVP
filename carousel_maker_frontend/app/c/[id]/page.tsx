import { Editor } from '@/components/carousel/editor';

export default async function CarouselPage({ params }: { params: Promise<{ id: string }> }) {
  return <Editor projectId={(await params).id} />;
}
