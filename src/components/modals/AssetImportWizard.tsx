import { useState } from "react";
import Papa from "papaparse";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Loader2 } from "lucide-react";
import type { Database } from "@/integrations/supabase/types";
import { useAuth } from "@/hooks/useAuth";
import { useWorkspace } from "@/hooks/useWorkspace";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/errors";

interface AssetImportWizardProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImportComplete?: () => void;
}

type WizardStep = "upload" | "mapping" | "preview" | "import";

interface ColumnMapping {
  hostname?: string;
  ip_address?: string;
  asset_type?: string;
  criticality?: string;
  environment?: string;
  os?: string;
  os_version?: string;
  mac_address?: string;
  owner?: string;
  location?: string;
  notes?: string;
  tags?: string;
}

interface ProcessedAsset {
  hostname: string;
  ip_address?: string;
  asset_type?: string;
  criticality: Database["public"]["Enums"]["asset_criticality"] | null;
  environment: Database["public"]["Enums"]["asset_environment"] | null;
  os?: string;
  os_version?: string;
  mac_address?: string;
  owner?: string;
  location?: string;
  notes?: string;
  tags?: string[];
  invalid_criticality?: string;
  invalid_environment?: string;
  isNew: boolean;
  existingId?: string;
}

interface SkippedRow {
  originalHostname: string;
  reason: string;
}

const validCriticality = new Set<Database["public"]["Enums"]["asset_criticality"]>([
  "critical",
  "high",
  "medium",
  "low",
]);
const validEnvironment = new Set<Database["public"]["Enums"]["asset_environment"]>([
  "production",
  "staging",
  "development",
  "testing",
  "dmz",
]);

const synonymMap: Record<keyof ColumnMapping, string[]> = {
  hostname: ["hostname", "host", "name", "dns_name"],
  ip_address: ["ip_address", "ip address", "ip"],
  asset_type: ["asset_type", "type"],
  criticality: ["criticality", "risk"],
  environment: ["environment", "env"],
  os: ["os", "operating_system", "operating system"],
  os_version: ["os_version", "os version"],
  mac_address: ["mac_address", "mac"],
  owner: ["owner"],
  location: ["location", "site"],
  notes: ["notes"],
  tags: ["tags"],
};

const detectMapping = (headers: string[]): ColumnMapping => {
  const mapping: ColumnMapping = {};
  for (const field of Object.keys(synonymMap) as (keyof ColumnMapping)[]) {
    const synonyms = synonymMap[field];
    const header = headers.find((h) =>
      synonyms.some((s) => h.toLowerCase() === s.toLowerCase())
    );
    if (header) {
      mapping[field] = header;
    }
  }
  return mapping;
};

export default function AssetImportWizard({
  open,
  onOpenChange,
  onImportComplete,
}: AssetImportWizardProps) {
  const [step, setStep] = useState<WizardStep>("upload");
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const { user } = useAuth();
  const { activeWorkspace } = useWorkspace();
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [processedRows, setProcessedRows] = useState<ProcessedAsset[]>([]);
  const [skippedRows, setSkippedRows] = useState<SkippedRow[]>([]);
  const [matchingExisting, setMatchingExisting] = useState(false);
  const [importProgress, setImportProgress] = useState(0);
  const [isImporting, setIsImporting] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: "greedy",
      delimiter: "",
      complete: (results) => {
        const detectedHeaders = results.meta.fields || [];
        setHeaders(detectedHeaders);
        setRows(results.data || []);
        setMapping(detectMapping(detectedHeaders));
        setStep("mapping");
      },
    });
  };

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen) {
      setStep("upload");
      setHeaders([]);
      setRows([]);
      setMapping({});
      setProcessedRows([]);
      setSkippedRows([]);
      setImportProgress(0);
      setIsImporting(false);
    }
    onOpenChange(nextOpen);
  };

  const handleImport = async () => {
    if (!activeWorkspace?.id || !user?.id) {
      toast.error("Workspace or user not found");
      return;
    }

    setIsImporting(true);
    setStep("import");
    setImportProgress(0);

    const total = processedRows.length;
    let processed = 0;
    let created = 0;
    let updated = 0;
    let errors = 0;

    for (const asset of processedRows) {
      try {
        if (asset.isNew) {
          const { error } = await supabase.from("assets").insert({
            user_id: user.id,
            workspace_id: activeWorkspace.id,
            hostname: asset.hostname,
            ip_address: asset.ip_address || null,
            asset_type: asset.asset_type || null,
            criticality: asset.criticality,
            environment: asset.environment,
            os: asset.os || null,
            os_version: asset.os_version || null,
            mac_address: asset.mac_address || null,
            owner: asset.owner || null,
            location: asset.location || null,
            notes: asset.notes || null,
            tags: asset.tags && asset.tags.length > 0 ? asset.tags : null,
          });
          if (error) throw error;
          created++;
        } else if (asset.existingId) {
          const { error } = await supabase
            .from("assets")
            .update({
              ip_address: asset.ip_address || null,
              asset_type: asset.asset_type || null,
              criticality: asset.criticality,
              environment: asset.environment,
              os: asset.os || null,
              os_version: asset.os_version || null,
              mac_address: asset.mac_address || null,
              owner: asset.owner || null,
              location: asset.location || null,
              notes: asset.notes || null,
              tags: asset.tags && asset.tags.length > 0 ? asset.tags : null,
            })
            .eq("id", asset.existingId);
          if (error) throw error;
          updated++;
        }
      } catch (err) {
        errors++;
        console.error("Failed to import asset:", asset.hostname, err);
      }

      processed++;
      setImportProgress(Math.round((processed / total) * 100));
    }

    setIsImporting(false);
    toast.success(`Import complete: ${created} created, ${updated} updated, ${errors} errors`);
    onImportComplete?.();
    handleClose(false);
  };

  const processPreview = async () => {
    const valid: ProcessedAsset[] = [];
    const skipped: SkippedRow[] = [];

    const hostnameColumn = mapping.hostname;

    const lastIndices = new Map<string, number>();
    rows.forEach((row, idx) => {
      if (!hostnameColumn) return;
      const hostname = (row[hostnameColumn] || "").trim();
      if (!hostname) return;
      lastIndices.set(hostname.toLowerCase(), idx);
    });

    rows.forEach((row, idx) => {
      const rawHostname = hostnameColumn ? row[hostnameColumn] : undefined;
      const hostname = (rawHostname || "").trim();

      if (!hostname) {
        skipped.push({
          originalHostname: rawHostname || "(empty)",
          reason: "Missing hostname",
        });
        return;
      }

      const key = hostname.toLowerCase();
      if (idx !== lastIndices.get(key)) {
        skipped.push({
          originalHostname: hostname,
          reason: "Superseded by a later row with the same hostname",
        });
        return;
      }

      let criticality: Database["public"]["Enums"]["asset_criticality"] | null = null;
      let invalidCriticality: string | undefined;
      if (mapping.criticality) {
        const val = (row[mapping.criticality] || "").trim().toLowerCase();
        if (val && validCriticality.has(val as Database["public"]["Enums"]["asset_criticality"])) {
          criticality = val as Database["public"]["Enums"]["asset_criticality"];
        } else if (val) {
          invalidCriticality = val;
        }
      }

      let environment: Database["public"]["Enums"]["asset_environment"] | null = null;
      let invalidEnvironment: string | undefined;
      if (mapping.environment) {
        const val = (row[mapping.environment] || "").trim().toLowerCase();
        if (val && validEnvironment.has(val as Database["public"]["Enums"]["asset_environment"])) {
          environment = val as Database["public"]["Enums"]["asset_environment"];
        } else if (val) {
          invalidEnvironment = val;
        }
      }

      const asset: ProcessedAsset = {
        hostname,
        ip_address: mapping.ip_address ? (row[mapping.ip_address]?.trim() || undefined) : undefined,
        asset_type: mapping.asset_type ? (row[mapping.asset_type]?.trim() || undefined) : undefined,
        criticality,
        environment,
        os: mapping.os ? (row[mapping.os]?.trim() || undefined) : undefined,
        os_version: mapping.os_version ? (row[mapping.os_version]?.trim() || undefined) : undefined,
        mac_address: mapping.mac_address ? (row[mapping.mac_address]?.trim() || undefined) : undefined,
        owner: mapping.owner ? (row[mapping.owner]?.trim() || undefined) : undefined,
        location: mapping.location ? (row[mapping.location]?.trim() || undefined) : undefined,
        notes: mapping.notes ? (row[mapping.notes]?.trim() || undefined) : undefined,
        tags: mapping.tags
          ? (row[mapping.tags] || "")
              .split(",")
              .map((t) => t.trim())
              .filter((t) => t.length > 0)
          : undefined,
        // TODO: match against existing assets from Supabase to determine
        // isNew/existingId — wired in the next stage.
        isNew: true,
      };

      if (invalidCriticality) {
        asset.invalid_criticality = invalidCriticality;
      }
      if (invalidEnvironment) {
        asset.invalid_environment = invalidEnvironment;
      }

      valid.push(asset);
    });

    setMatchingExisting(true);
    try {
      if (activeWorkspace?.id && valid.length > 0) {
        const { data: existing, error } = await supabase
          .from("assets")
          .select("id, hostname")
          .eq("workspace_id", activeWorkspace.id);
        if (error) throw error;
        const existingByHostname = new Map<string, string>();
        (existing || []).forEach((a) => {
          if (a.hostname) existingByHostname.set(a.hostname.toLowerCase(), a.id);
        });
        valid.forEach((asset) => {
          const existingId = existingByHostname.get(asset.hostname.toLowerCase());
          if (existingId) {
            asset.isNew = false;
            asset.existingId = existingId;
          }
        });
      }
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setMatchingExisting(false);
    }

    setProcessedRows(valid);
    setSkippedRows(skipped);
    setStep("preview");
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Import Assets</DialogTitle>
        </DialogHeader>

        <div className="flex items-center gap-2 text-sm text-muted-foreground mb-4">
          <span className={step === "upload" ? "font-medium text-foreground" : ""}>1. Upload</span>
          <span>→</span>
          <span className={step === "mapping" ? "font-medium text-foreground" : ""}>2. Mapping</span>
          <span>→</span>
          <span className={step === "preview" ? "font-medium text-foreground" : ""}>3. Preview</span>
          <span>→</span>
          <span className={step === "import" ? "font-medium text-foreground" : ""}>4. Import</span>
        </div>

        {step === "upload" && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">Select a CSV file of assets to import.</p>
            <input type="file" accept=".csv" onChange={handleFileChange} />
          </div>
        )}

        {step === "mapping" && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Map CSV columns to asset fields. Hostname is required.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(() => {
                const fields: (keyof ColumnMapping)[] = [
                  "hostname",
                  "ip_address",
                  "asset_type",
                  "criticality",
                  "environment",
                  "os",
                  "os_version",
                  "mac_address",
                  "owner",
                  "location",
                  "notes",
                  "tags",
                ];
                return fields.map((field) => {
                  const label = field.replace(/_/g, " ").replace(/\b\w/g, (l) => l.toUpperCase());
                  const isHostname = field === "hostname";
                  const selectedValue = mapping[field];
                  const options = ["Unmapped", ...headers];
                  return (
                    <div key={field}>
                      <label className="block text-sm font-medium mb-1">
                        {isHostname ? `${label} *` : label}
                      </label>
                      <Select
                        value={selectedValue || "Unmapped"}
                        onValueChange={(v) => {
                          if (v === "Unmapped") {
                            const newMapping = { ...mapping };
                            delete newMapping[field];
                            setMapping(newMapping);
                          } else {
                            setMapping({ ...mapping, [field]: v });
                          }
                        }}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select..." />
                        </SelectTrigger>
                        <SelectContent>
                          {options.map((opt) => (
                            <SelectItem key={opt} value={opt}>
                              {opt}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  );
                });
              })()}
            </div>
            <div className="flex justify-end">
              <Button onClick={processPreview} disabled={!mapping.hostname || matchingExisting}>
                {matchingExisting ? "Checking existing assets..." : "Next"}
              </Button>
            </div>
            {!mapping.hostname && (
              <p className="text-sm text-muted-foreground">
                Hostname must be mapped.
              </p>
            )}
          </div>
        )}

        {step === "preview" && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {processedRows.filter((a) => a.isNew).length} new, {processedRows.filter((a) => !a.isNew).length} to update, {skippedRows.length} skipped.
            </p>
            <div className="border rounded-lg overflow-auto max-h-96">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Status</TableHead>
                    <TableHead>Hostname</TableHead>
                    <TableHead>IP Address</TableHead>
                    <TableHead>Asset Type</TableHead>
                    <TableHead>Criticality</TableHead>
                    <TableHead>Environment</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {processedRows.map((asset, i) => (
                    <TableRow key={i}>
                      <TableCell>
                        <Badge variant={asset.isNew ? "secondary" : "outline"}>
                          {asset.isNew ? "New" : "Update"}
                        </Badge>
                      </TableCell>
                      <TableCell>{asset.hostname}</TableCell>
                      <TableCell>{asset.ip_address || "-"}</TableCell>
                      <TableCell>{asset.asset_type || "-"}</TableCell>
                      <TableCell>
                        {asset.invalid_criticality ? (
                          <span className="text-destructive">
                            {asset.criticality || "-"} (invalid: {asset.invalid_criticality})
                          </span>
                        ) : (
                          asset.criticality || "-"
                        )}
                      </TableCell>
                      <TableCell>
                        {asset.invalid_environment ? (
                          <span className="text-destructive">
                            {asset.environment || "-"} (invalid: {asset.invalid_environment})
                          </span>
                        ) : (
                          asset.environment || "-"
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {skippedRows.length > 0 && (
              <details className="border rounded-lg p-3">
                <summary className="text-sm font-medium cursor-pointer">
                  Skipped rows ({skippedRows.length})
                </summary>
                <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                  {skippedRows.map((row, i) => (
                    <li key={i}>
                      <Badge variant="destructive" className="mr-2">{row.reason}</Badge>
                      {row.originalHostname}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <div className="flex justify-end">
              <Button onClick={handleImport} disabled={processedRows.length === 0 || isImporting}>
                Import {processedRows.length} Asset{processedRows.length === 1 ? "" : "s"}
              </Button>
            </div>
          </div>
        )}

        {step === "import" && (
          <div className="p-6 space-y-6 flex flex-col items-center justify-center min-h-[200px]">
            <Loader2 className="h-10 w-10 text-primary animate-spin" />
            <div className="w-full max-w-md space-y-2">
              <Progress value={importProgress} className="h-2" />
              <p className="text-center text-sm text-muted-foreground">
                Importing assets... {importProgress}%
              </p>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}