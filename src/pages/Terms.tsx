import TidyLogo from "@/components/TidyLogo";
import { Link } from "react-router-dom";
import SeoHead from "@/components/landing/SeoHead";
import { useLanguage } from "@/contexts/LanguageContext";
import { ScopeFull } from "@/components/scope/ServiceScope";
import { MEMBER_GUIDE } from "@/lib/memberGuide";
import { GROUP_NAME } from "@/lib/serviceScope";

const Terms = () => {
  const { t, language } = useLanguage();
  const utilities = MEMBER_GUIDE.find(s => s.id === "water-electricity")?.[language === "es" ? "es" : "en"];
  return (
    <div className="min-h-screen bg-background">
      <SeoHead
        title={t("Terms of Service | Tidy Home Concierge")}
        description={t("Terms of Service for Tidy Home Concierge LLC — subscription cleaning, lawn care and Car Care in Miami ZIPs 33156, 33183 and 33186.")}
        canonical="https://jointidy.co/terms"
      />
      <div className="max-w-3xl mx-auto px-4 py-16">
        <div className="flex items-center gap-4 mb-8">
          <Link to="/">
            <TidyLogo size="sm" />
          </Link>
          <h1 className="text-2xl font-bold text-foreground">{t("Terms of Service")}</h1>
        </div>
        <p className="text-sm text-text-light mb-8">{t("Effective Date: March 25, 2026")}</p>

        <div className="prose prose-sm max-w-none space-y-6 text-foreground/80">
          <section>
            <h2 className="text-lg font-bold text-foreground">{t("1. Service Type")}</h2>
            <p>
              {t(
                "Tidy provides recurring maintenance services including house cleaning, lawn care, and Car Care. Tidy does NOT provide restoration, hazardous cleanup, or extreme-condition services unless purchased separately. Services are performed by independent contractors engaged by Tidy. Tidy carries commercial general liability coverage on every Tidy assignment, and contractors are background-checked.",
              )}
            </p>
          </section>
          <section>
            <h2 className="text-lg font-bold text-foreground">{t("2. Service Scope Limitations")}</h2>
            <p>
              {t(
                "Standard services include routine maintenance only. Not included: extreme buildup or neglect, hazardous materials, mold remediation, biohazard cleanup, heavy stain restoration, paint correction, construction debris cleanup.",
              )}
            </p>
            <div className="mt-4 space-y-8" id="whats-included">
              {(["cleaning", "lawn", "car_care"] as const).map((g) => (
                <div key={g}>
                  <h3 className="mb-2 text-base font-bold text-foreground">{GROUP_NAME[g][language === "es" ? 1 : 0]}</h3>
                  <ScopeFull group={g} />
                </div>
              ))}
            </div>
          </section>
          <section>
            <h2 className="text-lg font-bold text-foreground">{t("3. Access Requirements")}</h2>
            <p>
              {t(
                "Customer must provide safe and unobstructed access. Service may be skipped or rescheduled if your Tidy Pro cannot safely access the property.",
              )}
            </p>
          </section>
          {utilities && <section id="water-electricity">
            <h2 className="text-lg font-bold text-foreground">{utilities.heading}</h2>
            {utilities.items.map(item => <p key={item}>{item}</p>)}
          </section>}
          <section>
            <h2 className="text-lg font-bold text-foreground">{t("4. Weather Conditions")}</h2>
            <p>{t("Outdoor services may be rescheduled due to unsafe weather. Subscription remains active.")}</p>
          </section>
          <section>
            <h2 className="text-lg font-bold text-foreground">{t("5. Subscription Billing")}</h2>
            <p>
              {t(
                "All services are billed on a recurring monthly basis via Stripe. By signing up, you authorize Tidy to charge your payment method automatically on a recurring basis.",
              )}
            </p>
          </section>
          <section>
            <h2 className="text-lg font-bold text-foreground">{t("6. Failed Payments")}</h2>
            <p>{t("If payment fails, service may be paused until resolved. You will be notified immediately.")}</p>
          </section>
          <section>
            <h2 className="text-lg font-bold text-foreground">{t("7. Cancellation")}</h2>
            <p>
              {t(
                "You can cancel at any time from the Billing page in your account. Cancellation takes effect at the end of the billing period you have already paid for, so you keep the visits in that period and no further charge is made. We do not prorate or refund the period already paid. You can undo a cancellation any time before it takes effect. You can also pause your plan for up to 60 days from the Billing page, during which no charges are made and we hold your slot. You can skip an individual visit from your dashboard, which does not change your billing for that period.",
              )}
            </p>
          </section>
          <section>
            <h2 className="text-lg font-bold text-foreground">{t("8. Satisfaction")}</h2>
            <p>{t("Notify us within 48 hours of any service issue.")}</p>
          </section>
          <section>
            <h2 className="text-lg font-bold text-foreground">{t("9. SMS Communications")}</h2>
            <div className="space-y-2">
              <p>
                {t(
                  "By checking the SMS consent box and providing your phone number, you expressly consent to receive recurring automated promotional and informational text messages from Tidy Home Concierge LLC, including service updates, appointment reminders, and exclusive offers, at the phone number provided. Message frequency varies.",
                )}
              </p>
              <p>
                {t(
                  "Msg & data rates may apply. Consent to receive SMS messages is not a condition of any purchase. You may opt out at any time by replying STOP to any message. Reply HELP for assistance or contact",
                )}{" "}
                <a href="mailto:hello@jointidy.co" className="text-primary underline">
                  {t("hello@jointidy.co")}
                </a>
                .
              </p>
              <p>{t("Carriers are not liable for delayed or undelivered messages.")}</p>
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mt-3">
                <p className="font-semibold text-foreground">{t("SMS Data Privacy")}</p>
                <p>
                  {t(
                    "Text messaging opt-in data and consent will not be shared with any third parties or affiliates for marketing or promotional purposes. All other data-sharing categories specifically exclude text messaging opt-in data and consent.",
                  )}
                </p>
              </div>
            </div>
          </section>
          <section>
            <h2 className="text-lg font-bold text-foreground">{t("10. Limitation of Liability")}</h2>
            <p>{t("Tidy's liability is limited to the amount paid for the specific service in question.")}</p>
          </section>
          <section>
            <h2 className="text-lg font-bold text-foreground">{t("11. Governing Law")}</h2>
            <p>{t("These Terms are governed by the laws of the State of Florida.")}</p>
          </section>
          <section>
            <h2 className="text-lg font-bold text-foreground">{t("12. Contact")}</h2>
            <p>
              <a href="mailto:hello@jointidy.co" className="text-primary underline">
                {t("hello@jointidy.co")}
              </a>
            </p>
          </section>
          <section>
            <h2 className="text-lg font-bold text-foreground">{t("13. Pricing and Founding Rate")}</h2>
            <p>
              {t(
                "The price shown at signup is the price charged. Founding members — the first 25 homes per ZIP code — keep their signup rate for as long as their membership remains active and are not subject to later price increases. A founding rate is tied to continuous membership and does not carry over if the plan is cancelled and later restarted.",
              )}
            </p>
          </section>
          <section>
            <h2 className="text-lg font-bold text-foreground">{t("14. Referral Program")}</h2>
            <p>
              {t(
                "A member who refers a neighbor receives $50 in account credit after the neighbor's first paid month, plus $10 in account credit for each month the neighbor remains a paying member, for up to 12 months after that first paid month. Months in which the neighbor is paused, cancelled or unpaid earn no credit and do not extend the 12 months. The neighbor receives $50 off their first month and must not have been a Tidy customer before. Credits apply to the referring member's membership charges and have no cash value.",
              )}
            </p>
          </section>
          <section>
            <h2 className="text-lg font-bold text-foreground">{t("15. Founding Home Offer")}</h2>
            <p>
              {t(
                "Booking a Founding Home is free and takes no card. Tidy Customer Care confirms your first visit day, and you confirm your plan and add your card 48 hours before that visit. Nothing is charged until after your first visit is completed. Founding Homes receive $50 off their first month; this discount does not combine with the referral discount in section 14, and only one $50 first-month discount applies per home. Founding rates are available until January 10, 2027, or until 25 homes in your ZIP code have booked, whichever comes first. If you don't love your first visit, tell us within 48 hours and that visit is free: it is not charged, or it is refunded in full to your original payment method.",
              )}
            </p>
          </section>
        </div>

        <div className="mt-12">
          <Link to="/" className="text-sm text-primary hover:text-primary-deep font-medium transition-colors">
            {t("← Back to the site")}
          </Link>
        </div>
      </div>
    </div>
  );
};

export default Terms;
