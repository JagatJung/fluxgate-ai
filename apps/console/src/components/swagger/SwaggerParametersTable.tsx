interface SwaggerParametersTableProps {
  authorization: string;
  cacheBypass: boolean;
  cacheThreshold: number;
  stream: boolean;
  supportsChatHeaders: boolean;
  onChangeAuth: (val: string) => void;
  onChangeBypass: (val: boolean) => void;
  onChangeThreshold: (val: number) => void;
  onChangeStream: (val: boolean) => void;
}

function AuthRow({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <tr>
      <td className="px-3 py-2 font-semibold text-[#16191f]">Authorization</td>
      <td className="px-3 py-2 text-[#545b64]">header (string)</td>
      <td className="px-3 py-2">
        <input type="text" value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded-[2px] border border-[#d5dbdb] bg-white px-2 py-1 text-[#16191f]" />
      </td>
    </tr>
  );
}

function BooleanSelectRow({ name, typeLabel, value, onChange }: { name: string; typeLabel: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <tr>
      <td className="px-3 py-2 font-semibold text-[#16191f]">{name}</td>
      <td className="px-3 py-2 text-[#545b64]">{typeLabel}</td>
      <td className="px-3 py-2">
        <select value={String(value)} onChange={(e) => onChange(e.target.value === 'true')} className="rounded-[2px] border border-[#d5dbdb] bg-white px-2 py-1 text-[#16191f]">
          <option value="false">false</option>
          <option value="true">true</option>
        </select>
      </td>
    </tr>
  );
}

function ThresholdRow({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <tr>
      <td className="px-3 py-2 font-semibold text-[#16191f]">x-cache-threshold</td>
      <td className="px-3 py-2 text-[#545b64]">header (float)</td>
      <td className="flex items-center gap-3 px-3 py-2">
        <input type="number" min={0.8} max={0.99} step={0.01} value={value} onChange={(e) => onChange(Number(e.target.value) || 0.88)} className="w-20 rounded-[2px] border border-[#d5dbdb] bg-white px-2 py-1 text-[#16191f]" />
        <input type="range" min={0.8} max={0.99} step={0.01} value={value} onChange={(e) => onChange(Number(e.target.value))} className="accent-[#0073bb]" />
      </td>
    </tr>
  );
}

export function SwaggerParametersTable(props: SwaggerParametersTableProps) {
  return (
    <div className="overflow-x-auto rounded-[2px] border border-[#d5dbdb] bg-white">
      <table className="w-full border-collapse text-left text-[12px]">
        <thead className="border-b border-[#eaeded] bg-[#fafafa] text-[11px] font-bold uppercase text-[#545b64]">
          <tr>
            <th className="px-3 py-2">Name</th><th className="px-3 py-2">Type</th><th className="px-3 py-2">Value / Control</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#eaeded] font-mono text-[12px]">
          <AuthRow value={props.authorization} onChange={props.onChangeAuth} />
          {props.supportsChatHeaders && (
            <>
              <BooleanSelectRow name="x-cache-bypass" typeLabel="header (boolean)" value={props.cacheBypass} onChange={props.onChangeBypass} />
              <ThresholdRow value={props.cacheThreshold} onChange={props.onChangeThreshold} />
              <BooleanSelectRow name="stream" typeLabel="body (boolean)" value={props.stream} onChange={props.onChangeStream} />
            </>
          )}
        </tbody>
      </table>
    </div>
  );
}
