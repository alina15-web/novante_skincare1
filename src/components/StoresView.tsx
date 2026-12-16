import React, { useEffect, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { Clock, MapPin, MessageCircle, Navigation } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { StoreBranch } from '../types/store';
import {
  buildWhatsAppUrl,
  formatBranchPublicAddress,
  OFFICIAL_WHATSAPP_NUMBER,
} from '../utils/commerce';
import { t, loc, tr } from '../utils/i18n';
import { photoSources } from '../utils/images';

interface LatLngLiteral {
  lat: number;
  lng: number;
}

interface ResolvedBranchPlace {
  branchId: string;
  location: LatLngLiteral;
  placeId?: string;
}

function BranchMarker({
  branch,
  place,
  isSelected,
  onSelect,
}: {
  branch: StoreBranch;
  place: ResolvedBranchPlace;
  isSelected: boolean;
  onSelect: () => void;
}) {
  const { lang } = useStore();
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={place.location}
        title={loc(branch.name, lang)}
        onClick={onSelect}
      >
        <Pin background="#153E38" borderColor="#0E2B26" glyphColor="#D9C7A0" scale={1.15} />
      </AdvancedMarker>
      {isSelected && marker && (
        <InfoWindow anchor={marker} onCloseClick={onSelect} maxWidth={260}>
          <div className="p-1 text-[#0E2B26]">
            <p className="text-sm font-semibold">{loc(branch.name, lang)}</p>
            <p className="mt-1 text-xs text-[#0E2B26]/80">
              {formatBranchPublicAddress(branch, lang)}
            </p>
            <p className="mt-1 text-xs font-medium text-[#153E38]">{loc(branch.hours, lang)}</p>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function BranchesMapInner({
  branches,
  selectedBranchId,
  onSelectBranch,
  onPlacesResolved,
}: {
  branches: StoreBranch[];
  selectedBranchId: string | null;
  onSelectBranch: (id: string | null) => void;
  onPlacesResolved: (records: Record<string, ResolvedBranchPlace>) => void;
}) {
  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const [resolvedMap, setResolvedMap] = useState<Record<string, ResolvedBranchPlace>>({});

  useEffect(() => {
    if (!placesLib) return;
    let cancelled = false;

    const resolveAll = async () => {
      const nextMap: Record<string, ResolvedBranchPlace> = {};
      for (const branch of branches) {
        try {
          const { places } = await placesLib.Place.searchByText({
            textQuery: branch.mapSearchQuery,
            fields: ['location', 'id'],
            maxResultCount: 1,
          });
          const first = places?.[0];
          if (first?.location) {
            nextMap[branch.id] = {
              branchId: branch.id,
              location: {
                lat: first.location.lat(),
                lng: first.location.lng(),
              },
              placeId: first.id,
            };
          }
        } catch (err) {
          console.error('Places searchByText error:', err);
        }
      }

      if (!cancelled) {
        setResolvedMap(nextMap);
        onPlacesResolved(nextMap);

        const coords = Object.values(nextMap);
        if (map && coords.length > 0) {
          if (coords.length === 1) {
            map.setCenter(coords[0].location);
            map.setZoom(14);
          } else {
            const lats = coords.map((c) => c.location.lat);
            const lngs = coords.map((c) => c.location.lng);
            map.fitBounds(
              {
                north: Math.max(...lats),
                south: Math.min(...lats),
                east: Math.max(...lngs),
                west: Math.min(...lngs),
              },
              64
            );
          }
        }
      }
    };

    void resolveAll();
    return () => {
      cancelled = true;
    };
  }, [placesLib, branches, map, onPlacesResolved]);

  useEffect(() => {
    if (!map || !selectedBranchId) return;
    const target = resolvedMap[selectedBranchId];
    if (target) {
      map.panTo(target.location);
      map.setZoom(15);
    }
  }, [map, selectedBranchId, resolvedMap]);

  return (
    <>
      {branches.map((branch) => {
        const resolved = resolvedMap[branch.id];
        if (!resolved) return null;
        return (
          <BranchMarker
            key={branch.id}
            branch={branch}
            place={resolved}
            isSelected={selectedBranchId === branch.id}
            onSelect={() =>
              onSelectBranch(selectedBranchId === branch.id ? null : branch.id)
            }
          />
        );
      })}
    </>
  );
}

export function StoresView() {
  const { lang, branches, settings, gmpQuotaExceeded } = useStore();
  const labels = t(lang);
  const [selectedBranchId, setSelectedBranchId] = useState<string | null>(null);
  const [resolvedPlaces, setResolvedPlaces] = useState<Record<string, ResolvedBranchPlace>>({});

  const mapsApiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || '';
  const activeWhatsapp = settings.whatsappNumber || OFFICIAL_WHATSAPP_NUMBER;

  const buildDirectionsUrl = (branch: StoreBranch) => {
    const resolved = resolvedPlaces[branch.id];
    const base = 'https://www.google.com/maps/dir/?api=1';
    const dest = encodeURIComponent(branch.mapSearchQuery);
    if (resolved?.placeId) {
      return `${base}&destination=${dest}&destination_place_id=${encodeURIComponent(resolved.placeId)}`;
    }
    return `${base}&destination=${dest}`;
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-6 border-b border-[#153E38]/12 pb-8 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#153E38]">
            NOVANTÉ Skincare · {tr(lang, { ru: "Бишкек", kg: "Бишкек", en: "Bishkek", ko: "비슈케크" })}
          </p>
          <h1 className="mt-2 font-editorial text-4xl font-medium text-[#0E2B26] sm:text-5xl">
            {labels.navStores}
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#0E2B26]/75 sm:text-base">
            {tr(lang, {
              ru: 'Приглашаем на персональную консультацию и подбор ухода в наши бутики в Бишкеке.',
              kg: 'Күн сайын саат 10:00дөн 21:00гө чейин Бишкектеги бутиктерибизде сизди күтөбүз.',
              en: 'Visit our Bishkek boutiques for a personal consultation and a skincare routine chosen for you.',
              ko: '비슈케크 매장에서 1:1 상담과 맞춤 스킨케어 추천을 받아 보세요.',
            })}
          </p>
        </div>

        <a
          href={
            buildWhatsAppUrl(
              activeWhatsapp,
              tr(lang, {
                ru: 'Здравствуйте, NOVANTÉ! У меня вопрос по работе бутиков.',
                kg: 'Саламатсызбы, NOVANTÉ! Дүкөндөр боюнча суроом бар эле.',
                en: 'Hello, NOVANTÉ! I have a question about your boutiques.',
                ko: '안녕하세요, NOVANTÉ! 매장 관련 문의가 있습니다.',
              })
            ) || 'https://wa.me/996777660601'
          }
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex shrink-0 items-center gap-2 border border-[#153E38] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[#153E38] transition-colors hover:bg-[#153E38] hover:text-white"
        >
          <MessageCircle className="h-4 w-4" />
          <span>WhatsApp: {activeWhatsapp}</span>
        </a>
      </div>

      {/* Store Cards */}
      <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-2">
        {branches.map((branch) => (
          <article
            key={branch.id}
            className="flex flex-col justify-between border border-[#153E38]/15 bg-white"
          >
            <div>
              <div className="aspect-[4/3] w-full overflow-hidden bg-[#EEF2EF]">
                {branch.imageUrl ? (
                  <img
                    {...photoSources(branch.imageUrl, '(min-width: 1024px) 600px, 100vw')}
                    alt={loc(branch.name, lang)}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center px-6 text-center text-[#0E2B26]/55">
                    <MapPin className="h-7 w-7 text-[#153E38]/60" />
                    <p className="mt-2 text-xs font-medium">
                      {tr(lang, {
                        ru: 'Фотография филиала пока не загружена',
                        kg: 'Филиалдын сүрөтү жүктөлө элек',
                        en: 'No photo of this boutique yet',
                        ko: '매장 사진이 아직 없습니다',
                      })}
                    </p>
                  </div>
                )}
              </div>

              <div className="p-6 sm:p-8">
                <h2 className="font-editorial text-2xl font-semibold text-[#0E2B26] sm:text-3xl">
                  {loc(branch.name, lang)}
                </h2>

                <div className="mt-5 space-y-3 text-sm text-[#0E2B26]/85">
                  <div className="flex items-start gap-3">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#153E38]" />
                    <span>{formatBranchPublicAddress(branch, lang)}</span>
                  </div>
                  <div className="flex items-start gap-3">
                    <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#153E38]" />
                    <span>
                      {labels.storeHoursLabel}: {loc(branch.hours, lang)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 border-t border-[#153E38]/10 px-6 py-5 sm:px-8">
              <a
                href={buildDirectionsUrl(branch)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 bg-[#153E38] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#10312C]"
              >
                <Navigation className="h-4 w-4" />
                <span>{labels.buildRoute}</span>
              </a>

              <button
                type="button"
                onClick={() => setSelectedBranchId(branch.id)}
                className="border border-[#153E38]/30 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[#153E38] hover:bg-[#B7CBB8]/25"
              >
                {tr(lang, { ru: 'Показать на карте', kg: 'Картадан көрүү', en: 'Show on map', ko: '지도에서 보기' })}
              </button>

              <a
                href={
                  buildWhatsAppUrl(
                    activeWhatsapp,
                    tr(lang, {
                      ru: `Здравствуйте! Хочу уточнить наличие средств в ${branch.name.ru}.`,
                      kg: `Саламатсызбы! ${branch.name.kg} филиалы боюнча суроом бар эле.`,
                      en: `Hello! I'd like to check product availability at ${loc(branch.name, 'en')}.`,
                      ko: `안녕하세요! ${loc(branch.name, 'ko')} 매장의 재고를 확인하고 싶습니다.`,
                    })
                  ) || 'https://wa.me/996777660601'
                }
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 border border-[#153E38]/30 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[#153E38] hover:bg-[#B7CBB8]/25"
              >
                <MessageCircle className="h-4 w-4" />
                <span>WhatsApp</span>
              </a>
            </div>
          </article>
        ))}
      </div>

      {/* Interactive Google Map */}
      <section className="mt-12 border border-[#153E38]/15 bg-white">
        <div className="border-b border-[#153E38]/10 px-6 py-4">
          <h2 className="font-editorial text-2xl font-medium text-[#0E2B26]">
            {tr(lang, {
              ru: 'Интерактивная карта бутиков',
              kg: 'Бишкек картасы',
              en: 'Boutique map',
              ko: '매장 지도',
            })}
          </h2>
        </div>

        {mapsApiKey && !gmpQuotaExceeded ? (
          <div className="h-[440px] w-full">
            <APIProvider
              apiKey={mapsApiKey}
              language={tr(lang, { ru: 'ru', kg: 'ky', en: 'en', ko: 'ko' })}
              region="KG"
            >
              <GoogleMap
                mapId="DEMO_MAP_ID"
                defaultCenter={{ lat: 42.8746, lng: 74.5698 }}
                defaultZoom={12}
                gestureHandling="cooperative"
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                style={{ width: '100%', height: '100%' }}
              >
                <BranchesMapInner
                  branches={branches}
                  selectedBranchId={selectedBranchId}
                  onSelectBranch={setSelectedBranchId}
                  onPlacesResolved={setResolvedPlaces}
                />
              </GoogleMap>
            </APIProvider>
          </div>
        ) : (
          <div className="p-8 text-center">
            <p className="text-sm text-[#0E2B26]/75">
              {tr(lang, {
                ru: 'Для построения маршрута нажмите «Построить маршрут» на карточке нужного филиала.',
                kg: 'Картаны ачуу үчүн жогорудагы «Маршрут түзүү» баскычын колдонуңуз.',
                en: 'To get directions, press “Get directions” on the boutique card.',
                ko: '길찾기는 원하는 매장 카드의 “길찾기” 버튼을 눌러 주세요.',
              })}
            </p>
          </div>
        )}
      </section>
    </main>
  );
}
