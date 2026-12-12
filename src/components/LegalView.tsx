import React, { useEffect } from 'react';
import { useStore } from '../context/StoreContext';
import { tr } from '../utils/i18n';

export type LegalPage = 'offer' | 'privacy' | 'returns';

// TEMPLATE TEXTS. Before taking real payments, the shop owner must replace every
// [в квадратных скобках] placeholder with the seller's real details and have the texts
// checked by a lawyer. The Russian text is the binding version.
const SELLER = {
  name: '[ИП / ОсОО «Название»]',
  inn: '[ИНН]',
  address: '[юридический адрес, г. Бишкек]',
  email: '[e-mail]',
  phone: '+996 777 660 601',
};

interface Doc {
  title: string;
  sections: Array<{ h: string; p: string[] }>;
}

const DOCS: Record<LegalPage, { ru: Doc; en: Doc }> = {
  offer: {
    ru: {
      title: 'Публичная оферта',
      sections: [
        {
          h: '1. Общие положения',
          p: [
            `Настоящий документ — публичная оферта ${SELLER.name} (ИНН ${SELLER.inn}, адрес: ${SELLER.address}), далее «Продавец», о продаже товаров через сайт NOVANTÉ Skincare любому дееспособному лицу, далее «Покупатель».`,
            'Оформление заказа на сайте означает полное и безоговорочное принятие (акцепт) условий оферты в соответствии с Гражданским кодексом Кыргызской Республики.',
          ],
        },
        {
          h: '2. Товар и цена',
          p: [
            'Описание, состав и цены товаров указаны на сайте. Цены указаны в кыргызских сомах (KGS).',
            'Окончательная сумма заказа (с учётом скидок и доставки) рассчитывается сервером Продавца по ценам на момент оформления и показывается Покупателю до оплаты. Изменение цены после оформления заказа на него не влияет.',
          ],
        },
        {
          h: '3. Оформление и оплата заказа',
          p: [
            'Заказ оформляется через корзину сайта. Оплата возможна при получении либо онлайн: через платёжный сервис Finik (QR-код в приложении банка или банковская карта) или банковской картой.',
            'Онлайн-оплата проходит на защищённой странице платёжного провайдера; Продавец не получает и не хранит данные банковских карт.',
            'Заказ считается оплаченным после получения Продавцом подтверждения от платёжного провайдера.',
          ],
        },
        {
          h: '4. Доставка и получение',
          p: ['Сроки, стоимость и способы доставки и самовывоза указаны в разделе «Условия возврата и доставки».'],
        },
        {
          h: '5. Возврат',
          p: ['Возврат и обмен товара, а также возврат денежных средств — согласно разделу «Условия возврата и доставки» и законодательству КР о защите прав потребителей.'],
        },
        {
          h: '6. Ответственность и споры',
          p: [
            'Стороны решают споры путём переговоров. Претензии принимаются по адресу электронной почты Продавца. При недостижении согласия спор рассматривается в суде по законодательству Кыргызской Республики.',
          ],
        },
        {
          h: '7. Реквизиты Продавца',
          p: [`${SELLER.name}, ИНН ${SELLER.inn}, ${SELLER.address}. E-mail: ${SELLER.email}. Телефон: ${SELLER.phone}.`],
        },
      ],
    },
    en: {
      title: 'Public offer',
      sections: [
        {
          h: '1. General',
          p: [
            `This is a public offer by ${SELLER.name} (TIN ${SELLER.inn}, ${SELLER.address}), the "Seller", to sell goods through the NOVANTÉ Skincare website to any person with legal capacity, the "Buyer".`,
            'Placing an order on the website means full acceptance of this offer under the Civil Code of the Kyrgyz Republic.',
          ],
        },
        {
          h: '2. Goods and prices',
          p: [
            'Product descriptions and prices are shown on the website, in Kyrgyz som (KGS).',
            "The final order amount (discounts and delivery included) is calculated by the Seller's server at checkout and shown before payment.",
          ],
        },
        {
          h: '3. Ordering and payment',
          p: [
            'Payment is possible on receipt or online via Finik (QR in a banking app or bank card) or by bank card.',
            "Online payment happens on the payment provider's secure page; the Seller never receives or stores card details.",
            'An order is paid once the Seller receives confirmation from the payment provider.',
          ],
        },
        { h: '4. Delivery', p: ['See "Returns and delivery".'] },
        { h: '5. Returns', p: ['See "Returns and delivery" and the consumer protection law of the Kyrgyz Republic.'] },
        {
          h: '6. Disputes',
          p: ['Disputes are settled by negotiation, otherwise in court under the law of the Kyrgyz Republic.'],
        },
        {
          h: '7. Seller details',
          p: [`${SELLER.name}, TIN ${SELLER.inn}, ${SELLER.address}. E-mail: ${SELLER.email}. Phone: ${SELLER.phone}.`],
        },
      ],
    },
  },
  privacy: {
    ru: {
      title: 'Политика конфиденциальности',
      sections: [
        {
          h: '1. Какие данные мы собираем',
          p: [
            'При оформлении заказа: имя, номер телефона, адрес доставки (если выбрана доставка), комментарий к заказу и состав заказа.',
            'Данные банковских карт и банковских приложений обрабатывает платёжный провайдер (Finik, Stripe); Продавец их не получает и не хранит.',
          ],
        },
        {
          h: '2. Зачем',
          p: ['Чтобы принять, оплатить, собрать и доставить заказ, связаться с Покупателем по заказу и выполнить требования закона.'],
        },
        {
          h: '3. Кому передаём',
          p: [
            'Платёжным провайдерам — сумму и номер заказа для проведения оплаты; службе доставки — данные, нужные для доставки; хостинг-провайдерам сайта и базы данных. Данные не продаются третьим лицам.',
          ],
        },
        {
          h: '4. Хранение и защита',
          p: [
            'Данные хранятся в защищённой базе данных, доступ к которой есть только у сервера магазина и администраторов. Передача данных идёт по зашифрованному соединению (HTTPS).',
          ],
        },
        {
          h: '5. Ваши права',
          p: [
            `Вы можете запросить сведения о своих данных, их исправление или удаление, написав на ${SELLER.email}. Обработка ведётся в соответствии с Законом КР «Об информации персонального характера».`,
          ],
        },
        { h: '6. Оператор данных', p: [`${SELLER.name}, ИНН ${SELLER.inn}, ${SELLER.address}.`] },
      ],
    },
    en: {
      title: 'Privacy policy',
      sections: [
        {
          h: '1. What we collect',
          p: [
            'When you order: name, phone number, delivery address (for delivery), order comment and contents.',
            'Card and banking data are processed by the payment provider (Finik, Stripe); the Seller never receives or stores them.',
          ],
        },
        { h: '2. Why', p: ['To accept, take payment for, prepare and deliver your order, contact you about it and meet legal obligations.'] },
        {
          h: '3. Who we share it with',
          p: ['Payment providers (amount and order number), the delivery service, and our hosting providers. We never sell your data.'],
        },
        { h: '4. Storage and security', p: ['Data is kept in a protected database reachable only by the shop server and administrators, and sent over HTTPS.'] },
        {
          h: '5. Your rights',
          p: [`Ask for access, correction or deletion at ${SELLER.email}, under the Kyrgyz law on personal information.`],
        },
        { h: '6. Data controller', p: [`${SELLER.name}, TIN ${SELLER.inn}, ${SELLER.address}.`] },
      ],
    },
  },
  returns: {
    ru: {
      title: 'Условия возврата и доставки',
      sections: [
        {
          h: '1. Доставка',
          p: [
            'Доставка по Бишкеку курьером: [сроки, например 1–2 рабочих дня]. Стоимость доставки рассчитывается в корзине и включается в сумму заказа; при заказе от суммы, указанной в корзине, доставка бесплатна.',
            'Самовывоз из бутиков NOVANTÉ — после подтверждения готовности заказа. Адреса и часы работы — в разделе «Бутики».',
            'При получении проверьте упаковку и комплектность заказа.',
          ],
        },
        {
          h: '2. Возврат товара надлежащего качества',
          p: [
            'Косметические и парфюмерные товары надлежащего качества возврату и обмену не подлежат, если иное не предусмотрено законодательством КР. Невскрытый товар в целой упаковке можно вернуть или обменять в течение [14] дней по договорённости с магазином.',
          ],
        },
        {
          h: '3. Товар ненадлежащего качества',
          p: [
            `Если товар оказался с браком, повреждён или не соответствует заказу, сообщите нам в течение [7] дней по телефону ${SELLER.phone} или на ${SELLER.email}, приложив фото. Мы заменим товар или вернём деньги.`,
          ],
        },
        {
          h: '4. Возврат денег',
          p: [
            'Деньги возвращаются тем же способом, которым была произведена оплата: на карту или счёт через платёжного провайдера (Finik, Stripe) — обычно в течение [до 10] рабочих дней, в зависимости от банка; при оплате наличными — наличными в бутике.',
            'Если онлайн-оплата не завершилась, деньги не списываются, а заказ автоматически отменяется.',
          ],
        },
        { h: '5. Контакты', p: [`${SELLER.name}. Телефон / WhatsApp: ${SELLER.phone}. E-mail: ${SELLER.email}.`] },
      ],
    },
    en: {
      title: 'Returns and delivery',
      sections: [
        {
          h: '1. Delivery',
          p: [
            'Courier delivery in Bishkek: [e.g. 1–2 business days]. The fee is calculated in the cart and included in the total; delivery is free above the amount shown in the cart.',
            'Pick-up from NOVANTÉ boutiques once your order is ready. See "Boutiques" for addresses and hours.',
          ],
        },
        {
          h: '2. Returning goods of proper quality',
          p: [
            'Cosmetics and perfumes of proper quality cannot be returned or exchanged unless Kyrgyz law provides otherwise. Unopened items in intact packaging may be returned or exchanged within [14] days by agreement.',
          ],
        },
        {
          h: '3. Defective goods',
          p: [`If an item is defective, damaged or not what you ordered, tell us within [7] days at ${SELLER.phone} or ${SELLER.email} with a photo; we will replace it or refund you.`],
        },
        {
          h: '4. Refunds',
          p: [
            'Refunds go back the way you paid: to your card or account through the payment provider (Finik, Stripe), usually within [10] business days depending on your bank; cash payments are refunded in cash at the boutique.',
            'If an online payment did not complete, you are not charged and the order is cancelled automatically.',
          ],
        },
        { h: '5. Contacts', p: [`${SELLER.name}. Phone / WhatsApp: ${SELLER.phone}. E-mail: ${SELLER.email}.`] },
      ],
    },
  },
};

export function LegalView({ page }: { page: LegalPage }) {
  const { lang } = useStore();
  const doc = lang === 'en' || lang === 'ko' ? DOCS[page].en : DOCS[page].ru;

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [page]);

  return (
    <article className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <h1 className="font-editorial text-3xl font-medium text-[#0E2B26] sm:text-4xl">{doc.title}</h1>
      {lang !== 'ru' && (
        <p className="mt-3 text-xs text-[#0E2B26]/60">
          {tr(lang, {
            ru: '',
            kg: 'Документтин расмий тексти орус тилинде.',
            en: 'The Russian version of this document is binding.',
            ko: '이 문서는 러시아어본이 공식 버전입니다.',
          })}
        </p>
      )}
      <div className="mt-8 space-y-8 text-sm leading-relaxed text-[#0E2B26]/85">
        {doc.sections.map((s) => (
          <section key={s.h}>
            <h2 className="text-base font-semibold text-[#153E38]">{s.h}</h2>
            {s.p.map((text) => (
              <p key={text} className="mt-2">
                {text}
              </p>
            ))}
          </section>
        ))}
      </div>
    </article>
  );
}
