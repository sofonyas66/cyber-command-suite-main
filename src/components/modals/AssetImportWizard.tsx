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
  const [mapping, setMapping] = useState<ColumnMapping>({});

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
    }
    onOpenChange(nextOpen);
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
              <Button
                onClick={() => setStep("preview")}
                disabled={!mapping.hostname}
              >
                Next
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
              {rows.length} row{rows.length === 1 ? "" : "s"} parsed.
            </p>
            <div className="flex justify-end">
              <Button onClick={() => setStep("import")}>Confirm Import</Button>
            </div>
          </div>
        )}

        {step === "import" && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">Importing... (not yet implemented)</p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}