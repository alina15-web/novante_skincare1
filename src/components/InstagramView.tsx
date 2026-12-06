import React from 'react';
import { ExternalLink, Film, Instagram } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { t, tr } from '../utils/i18n';

export function InstagramView() {
  const { lang, instagramPosts, instagramGraphConnected, settings } = useStore();
  const labels = t(lang);

  return (
    <main className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="flex flex-col items-start justify-between gap-6 border-b border-[#153E38]/15 pb-10 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#153E38]">
            {settings.instagramHandle}
          </p>
          <h1 className="mt-2 font-editorial text-4xl font-medium text-[#0E2B26] sm:text-5xl">
            {labels.sectionInstagram}
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#0E2B26]/75 sm:text-base">
            {labels.instagramEmptyHint}
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <a
            href={settings.instagramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 bg-[#153E38] px-6 py-3 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#10312C]"
          >
            <Instagram className="h-4 w-4" />
            <span>{labels.followInstagram}</span>
          </a>
          <a
            href={settings.instagramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 border border-[#153E38]/30 px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[#153E38] hover:bg-[#B7CBB8]/20"
          >
            <span>{labels.openInstagramProfile}</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      {instagramPosts.length === 0 ? (
        <div className="mt-12 grid grid-cols-1 gap-8 border border-[#153E38]/15 bg-[#E9EFEA] p-10 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7">
            <h2 className="font-editorial text-3xl font-medium text-[#0E2B26]">
              {settings.instagramHandle}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#0E2B26]/80">
              {tr(lang, {
                ru: 'Лента отображает только реальные публикации из официального Instagram Graph API (Meta) или добавленные владельцем магазина через админ-панель — без вымышленных постов.',
                kg: 'Бул бөлүм расмий Instagram Graph API же админ-панель аркылуу кошулган чыныгы жарыяларды гана көрсөтөт.',
                en: 'This feed shows only real posts from the official Instagram Graph API (Meta) or ones added by the store owner in the admin panel — no made-up posts.',
                ko: '이 피드에는 공식 Instagram Graph API(Meta)의 실제 게시물이나 매장 관리자가 직접 추가한 게시물만 표시됩니다.',
              })}
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-4 text-xs text-[#153E38]">
              <span>
                Meta Graph API:{' '}
                {instagramGraphConnected
                  ? tr(lang, { ru: 'Подключён', kg: 'Туташтырылган', en: 'Connected', ko: '연결됨' })
                  : tr(lang, {
                      ru: 'Ожидает токен · активен ручной режим в админ-панели',
                      kg: 'Кол менен башкаруу режими',
                      en: 'Awaiting token · manual mode active in the admin panel',
                      ko: '토큰 대기 중 · 관리자 페이지 수동 모드',
                    })}
              </span>
            </div>
          </div>

          <div className="lg:col-span-5 flex justify-end">
            <a
              href={settings.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center justify-center gap-3 bg-[#153E38] px-6 py-5 text-sm font-semibold text-white hover:bg-[#10312C]"
            >
              <Instagram className="h-5 w-5 text-[#D9C7A0]" />
              <span>{settings.instagramHandle}</span>
              <ExternalLink className="h-4 w-4" />
            </a>
          </div>
        </div>
      ) : (
        <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {instagramPosts.map((post) => (
            <a
              key={post.id}
              href={post.permalink}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex flex-col border border-[#153E38]/12 bg-white transition-transform duration-200 hover:-translate-y-0.5"
            >
              <div className="relative aspect-square w-full overflow-hidden bg-[#EEF2EF]">
                <img
                  src={post.mediaUrl}
                  alt={post.caption || 'NOVANTÉ Instagram'}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
                {post.mediaType === 'REELS' && (
                  <span className="absolute top-3 right-3 inline-flex items-center gap-1 bg-[#0E2B26]/85 px-2.5 py-1 text-[11px] font-medium text-white">
                    <Film className="h-3.5 w-3.5" />
                    Reels
                  </span>
                )}
              </div>
              <div className="flex flex-1 flex-col justify-between p-5">
                <p className="line-clamp-3 text-sm leading-relaxed text-[#0E2B26]/80">
                  {post.caption || settings.instagramHandle}
                </p>
                <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#153E38]">
                  <span>{labels.openInstagramProfile}</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </span>
              </div>
            </a>
          ))}
        </div>
      )}
    </main>
  );
}
