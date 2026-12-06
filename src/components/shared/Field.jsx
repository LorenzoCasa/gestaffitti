export default function Field({ label, children }) {
  return (
    <div style={{marginBottom:"0.9rem"}}>
      <label style={{display:"block",color:"#8a7a60",fontSize:"0.7rem",letterSpacing:"0.1em",textTransform:"uppercase",marginBottom:"0.35rem",fontFamily:"'Playfair Display',serif"}}>{label}</label>
      {children}
    </div>
  );
}
