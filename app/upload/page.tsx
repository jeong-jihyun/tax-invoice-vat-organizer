"use client";
import { useState } from "react";
import Link from "next/link";
import { FileUp, Paperclip } from "lucide-react";
import { useStore } from "@/lib/store";

export default function Upload() {
  const { toast } = useStore();
  const [files, setFiles] = useState<File[]>([]);
  return (
    <>
      <h1>증빙 자료 추가</h1>
      <p className="sub">엑셀·CSV 불러오기, 사진·PDF 첨부, 직접 입력을 이 화면에서 하게 됩니다.</p>
      <div className="grid2">
        <div className="card">
          <label className="filebox" style={{ display: "block", cursor: "pointer" }}>
            <FileUp size={28} />
            <b style={{ display: "block", marginTop: 8 }}>파일 선택</b>
            <span className="sub">PDF, JPG, PNG, XLSX, CSV</span>
            <input type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.csv,.xlsx,.xls" style={{ display: "block", margin: "12px auto 0", maxWidth: "100%", fontSize: 12 }}
              onChange={(e) => setFiles([...(e.target.files || [])])} />
          </label>
          {files.map((f) => (
            <div className="item" key={f.name + f.size}>
              <span className="avatar"><Paperclip size={18} /></span>
              <span className="item-main"><b className="ellipsis">{f.name}</b><small>{(f.size / 1024).toFixed(1)} KB</small></span>
            </div>
          ))}
          <label className="field-label" htmlFor="type">자료 유형</label>
          <select id="type" className="field"><option>전자세금계산서(홈택스)</option><option>카드 사용 내역</option><option>현금영수증</option><option>기타 증빙</option></select>
          <button className="btn green" onClick={() => toast("파일 읽기는 3단계에서 연결됩니다.")}>자료 불러오기</button>
        </div>
        <div>
          <Link href="/transactions/new" className="btn secondary">증빙 보며 직접 입력하기</Link>
          <div className="notice">지금은 파일 선택만 됩니다. 3단계에서 엑셀·CSV를 읽어 거래로 등록하고, 사진·PDF를 거래에 붙이는 기능이 들어갑니다. 파일은 서버로 보내지 않고 이 기기에만 저장할 예정입니다.</div>
        </div>
      </div>
    </>
  );
}
