// src/app/provider/[id]/portfolio/page.tsx
'use client';

import { useParams, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { db } from '@/lib/supabase-any';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useState } from 'react';
import { NimartSpinner } from '@/components/common/NimartSpinner';

export default function ProviderPortfolio() {
  const params = useParams();
  const id = params?.id as string;
  const router = useRouter();
  const [currentIndex, setCurrentIndex] = useState(0);

  const { data: portfolio, isLoading } = useQuery({
    queryKey: ['provider-portfolio', id],
    queryFn: async () => {
      if (!id) return [];
      const { data, error } = await db
        .from('portfolio_images')
        .select('*')
        .eq('provider_id', id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data as any[]) || [];
    },
    enabled: !!id,
  });

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-black">
        <NimartSpinner size="lg" />
      </div>
    );
  }

  if (!portfolio || portfolio.length === 0) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-black text-white">
        <p className="text-gray-400">No portfolio images available.</p>
        <button onClick={() => router.back()} className="mt-4 text-primary-500 hover:underline">
          Go back
        </button>
      </div>
    );
  }

  const currentImage = portfolio[currentIndex] as any;

  const goToPrevious = () => {
    setCurrentIndex(prev => (prev > 0 ? prev - 1 : prev));
  };
  const goToNext = () => {
    setCurrentIndex(prev => (prev < portfolio.length - 1 ? prev + 1 : prev));
  };

  return (
    <div className="min-h-screen bg-black flex flex-col relative pt-16">
      
      {/* CLOSE BUTTON - Positioned below the main header */}
      <button
        onClick={() => router.back()}
        className="absolute top-20 right-4 z-30 p-3 bg-black/60 backdrop-blur-md text-white rounded-full hover:bg-white/20 transition-colors border border-white/20 shadow-lg"
        aria-label="Close portfolio"
      >
        <X className="h-6 w-6" />
      </button>

      {/* Main image */}
      <div className="flex-1 relative flex items-center justify-center p-4 sm:p-8 pt-4 pb-20">
        <img
          src={currentImage.image_url.split('?')[0]}
          alt={currentImage.title || 'Portfolio image'}
          className="max-h-[75vh] max-w-full object-contain rounded-md"
        />

        {/* Navigation arrows */}
        {portfolio.length > 1 && (
          <>
            <button
              onClick={goToPrevious}
              disabled={currentIndex === 0}
              className="absolute left-4 top-1/2 -translate-y-1/2 p-3 bg-white/10 backdrop-blur-md text-white rounded-full disabled:opacity-20 hover:bg-white/20 transition"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>
            <button
              onClick={goToNext}
              disabled={currentIndex === portfolio.length - 1}
              className="absolute right-4 top-1/2 -translate-y-1/2 p-3 bg-white/10 backdrop-blur-md text-white rounded-full disabled:opacity-20 hover:bg-white/20 transition"
            >
              <ChevronRight className="h-6 w-6" />
            </button>
          </>
        )}
      </div>

      {/* Thumbnail strip */}
      <div className="py-4 px-4 bg-black/80 backdrop-blur-md border-t border-white/10 z-20">
        <div className="flex gap-3 overflow-x-auto hide-scrollbar justify-center max-w-5xl mx-auto">
          {portfolio.map((img: any, idx: number) => (
            <button
              key={img.id}
              onClick={() => setCurrentIndex(idx)}
              className={`flex-shrink-0 w-14 h-14 sm:w-16 sm:h-16 rounded-lg overflow-hidden border-2 transition-all ${
                idx === currentIndex
                  ? 'border-primary-500 opacity-100 scale-105'
                  : 'border-transparent opacity-50 hover:opacity-100'
              }`}
            >
              <img
                src={img.image_url}
                alt="thumbnail"
                className="w-full h-full object-cover"
                loading="lazy"
              />
            </button>
          ))}
        </div>
      </div>
      
      {/* Hide scrollbar CSS */}
      <style dangerouslySetInnerHTML={{__html: `
        .hide-scrollbar::-webkit-scrollbar { display: none; }
        .hide-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
      `}} />
    </div>
  );
}