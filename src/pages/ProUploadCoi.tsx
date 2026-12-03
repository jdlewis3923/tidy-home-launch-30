import "@/styles/area-utilities.css";
import { useEffect, useState } from "react";
import { m as motion } from "framer-motion";
import withMotion from "@/components/motion/withMotion";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { ShieldCheck, Upload, FileCheck2, Loader2 } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { insurancePdf } from "@/lib/insurance-photo";

function ProUploadCoi() {
  const {language}=useLanguage(); const es=language==="es";
  const navigate = useNavigate();
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [carrier, setCarrier] = useState("");
  const [policy, setPolicy] = useState("");
  const [effective, setEffective] = useState("");
  const [expires, setExpires] = useState("");
  const [currentStatus, setCurrentStatus] = useState<string>("pending_upload");
  const [currentUrl, setCurrentUrl] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.getUser();
      if (!data.user) {
        navigate("/pro/login");
        return;
      }
      setUserId(data.user.id);
      const { data: app } = await supabase
        .from("applicants")
        .select("coi_review_status, coi_pdf_url, coi_carrier_name, coi_policy_number, coi_effective_date, coi_expires_at")
        .eq("contractor_id", data.user.id)
        .maybeSingle();
      if (app) {
        setCurrentStatus(app.coi_review_status ?? "pending_upload");
        setCurrentUrl(app.coi_pdf_url);
        setCarrier(app.coi_carrier_name ?? "");
        setPolicy(app.coi_policy_number ?? "");
        setEffective(app.coi_effective_date ?? "");
        setExpires(app.coi_expires_at ?? "");
      }
      setLoading(false);
    })();
  }, [navigate]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !userId) {
      toast.error(es?"Seleccione una foto o PDF":"Select a photo or PDF first");
      return;
    }
    if (!["application/pdf","image/jpeg","image/png","image/webp"].includes(file.type) || file.size>10*1024*1024) {
      toast.error(es?"Foto o PDF, máximo 10 MB":"Photo or PDF, maximum 10 MB");
      return;
    }
    setSubmitting(true);
    try {
      const uploadFile=await insurancePdf(file);
      const path = `${userId}/coi-${Date.now()}.pdf`;
      const { error: upErr } = await supabase.storage
        .from("contractor-coi-pdfs")
        .upload(path, uploadFile, { contentType: "application/pdf", upsert: false });
      if (upErr) throw upErr;

      const { error: updErr } = await supabase.rpc("signing_day_upload_certificate", {
        _path:path,_carrier:carrier,_policy:policy,_effective:effective,_expires:expires,
      });
      if (updErr) throw updErr;

      toast.success(es?"Certificado recibido. Revisión dentro de 1 día.":"Certificate submitted. Review within 1 day.");
      setCurrentStatus("pending_review");
      setCurrentUrl(path);
      setFile(null);
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen grid place-items-center bg-gradient-to-br from-slate-50 to-blue-50">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/40 to-amber-50/30 p-6">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-2xl mx-auto"
      >
        <div className="mb-6 flex items-center gap-3">
          <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-blue-600 to-blue-800 grid place-items-center shadow-lg">
            <ShieldCheck className="h-6 w-6 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{es?"Subir certificado de seguro":"Upload Certificate of Insurance"}</h1>
            <p className="text-sm text-slate-600">{es?"Foto o PDF · Revisión dentro de 1 día":"Photo or PDF · Reviewed within 1 day"}</p>
          </div>
        </div>

        <Card className="border-slate-200 shadow-xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileCheck2 className="h-5 w-5 text-blue-600" />
              {es?"Estado":"Status"}: <span className="capitalize text-blue-700">{currentStatus.replace(/_/g, " ")}</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={onSubmit} className="space-y-4">
              <div>
                <Label>{es?"Foto o PDF":"Photo or PDF"}</Label>
                <Input
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,image/webp"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  required={!currentUrl}
                />
                {currentUrl && (
                    <p className="text-xs text-slate-500 mt-1">{es?"Certificado guardado. Suba otro para reemplazarlo.":"Current file on record. Upload to replace."}</p>
                )}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>{es?"Aseguradora":"Carrier"}</Label>
                  <Input required maxLength={200} value={carrier} onChange={(e) => setCarrier(e.target.value)} placeholder="State Farm" />
                </div>
                <div>
                  <Label>{es?"Póliza":"Policy #"}</Label>
                  <Input required maxLength={200} value={policy} onChange={(e) => setPolicy(e.target.value)} placeholder="ABC-12345" />
                </div>
                <div>
                  <Label>{es?"Vigencia":"Effective"}</Label>
                  <Input required type="date" value={effective} onChange={(e) => setEffective(e.target.value)} />
                </div>
                <div>
                  <Label>{es?"Vencimiento":"Expires"}</Label>
                  <Input required type="date" value={expires} onChange={(e) => setExpires(e.target.value)} />
                </div>
              </div>
              <Button
                type="submit"
                disabled={submitting}
                className="w-full bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <Upload className="h-4 w-4 mr-2" /> {es?"Enviar para revisión":"Submit for Review"}
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}

export default withMotion(ProUploadCoi);
