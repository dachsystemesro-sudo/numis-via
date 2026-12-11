using System;
using System.IO;
using System.Text;
using System.Diagnostics;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Collections.Generic;
using System.Web.Script.Serialization;
using Microsoft.Win32.SafeHandles;
// Test-only executable. All filesystem objects are NEW synthetic C: objects.
// No original source path, photographs, archive or station discovery.
class NativeSourceDiagnostics {
 [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)] static extern SafeFileHandle CreateFileW(string p,uint access,uint share,IntPtr sa,uint disposition,uint flags,IntPtr template);
 static JavaScriptSerializer json=new JavaScriptSerializer();
 static string stage="initial";static Dictionary<string,object> lastSafe=null;
 static void Need(bool b){if(!b)throw new Exception("synthetic_assertion_failed");}
 static Dictionary<string,object> Check(string helper,string target) {
  var start=new ProcessStartInfo(helper,"check-source \""+target+"\"");start.UseShellExecute=false;start.CreateNoWindow=true;start.RedirectStandardOutput=true;start.RedirectStandardError=true;start.StandardOutputEncoding=Encoding.UTF8;
  using(var p=Process.Start(start)){string output=p.StandardOutput.ReadToEnd(),error=p.StandardError.ReadToEnd();Need(p.WaitForExit(30000));Need(error.Length==0);var r=json.Deserialize<Dictionary<string,object>>(output);r["exit_code"]=p.ExitCode;lastSafe=new Dictionary<string,object>();foreach(string key in new string[]{"exit_code","valid","error","win32_error","path_segment_index","path_segment_index_base"})if(r.ContainsKey(key))lastSafe[key]=r[key];return r;}
 }
 static Dictionary<string,object> Safe(string id,string kind,Dictionary<string,object> r,int expected) {
  Need(r.ContainsKey("win32_error")&&r.ContainsKey("path_segment_index")&&r.ContainsKey("path_segment_index_base"));
  int win=Convert.ToInt32(r["win32_error"]),segment=Convert.ToInt32(r["path_segment_index"]);
  Need(Convert.ToInt32(r["exit_code"])==1&&Convert.ToBoolean(r["valid"])==false&&Convert.ToString(r["error"])=="path_open_failed"&&segment==expected&&Convert.ToInt32(r["path_segment_index_base"])==0);
  Need(r.Count==9); // Only safe status/diagnostic fields, plus harness exit code.
  return new Dictionary<string,object>{{"case",id},{"kind",kind},{"exit_code",1},{"valid",false},{"error","path_open_failed"},{"win32_error",win},{"path_segment_index",segment},{"expected_segment_index",expected},{"path_segment_index_base",0},{"passed",true}};
 }
 static int Main(string[] args) {
  try {
   Need(args.Length==1);
   string helper=Path.GetFullPath(args[0]),root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"NUMIS-VIA-NativeDiagnosticsSynthetic-"+Guid.NewGuid().ToString());
   var assembly=Assembly.LoadFrom(helper);var provider=assembly.GetType("NativeStorage",true);var make=provider.GetMethod("NewObject");
   stage="new_synthetic_root";make.Invoke(null,new object[]{root,null,false});
   var cases=new List<Dictionary<string,object>>();
   string missing=Path.Combine(root,"missing.bin");int leafIndex=missing.Substring(3).Split('\\').Length;
   stage="missing_leaf";var first=Safe("missing_leaf","actual_windows",Check(helper,missing),leafIndex);Need(Convert.ToInt32(first["win32_error"])==2||Convert.ToInt32(first["win32_error"])==3);cases.Add(first);
   string missingParent=Path.Combine(root,"absent-parent","child.bin");
   stage="missing_parent";var second=Safe("missing_parent","actual_windows",Check(helper,missingParent),leafIndex);Need(Convert.ToInt32(second["win32_error"])==2||Convert.ToInt32(second["win32_error"])==3);cases.Add(second);
   string conflict=Path.Combine(root,"conflict.bin");
   // DELETE access is HELD only on a brand-new synthetic object. There is NO
   // deletion or DELETE_ON_CLOSE. Provider's unchanged share=3 excludes it.
   stage="sharing_hold";var held=CreateFileW(conflict,0x10000,7,IntPtr.Zero,1,0x80,IntPtr.Zero);
   int heldError=Marshal.GetLastWin32Error();Need(!held.IsInvalid);
   bool sharingReproduced=false;
   stage="sharing_check";using(held){var observed=Check(helper,conflict);
    if(!Convert.ToBoolean(observed["valid"])) {var sharing=Safe("sharing_conflict","actual_windows",observed,leafIndex);Need(Convert.ToInt32(sharing["win32_error"])==32);cases.Add(sharing);sharingReproduced=true;}
    else {Need(Convert.ToInt32(observed["exit_code"])==0&&!observed.ContainsKey("win32_error"));cases.Add(new Dictionary<string,object>{{"case","metadata_under_delete_holder"},{"kind","actual_windows"},{"exit_code",0},{"valid",true},{"sharing_conflict_reproduced",false},{"passed",true}});}
   }
   stage="baseline";var baseline=Check(helper,conflict);Need(Convert.ToBoolean(baseline["valid"])&&Convert.ToInt32(baseline["exit_code"])==0&&!baseline.ContainsKey("win32_error"));
   cases.Add(new Dictionary<string,object>{{"case","normal_metadata_after_release"},{"kind","actual_windows"},{"exit_code",0},{"valid",true},{"passed",true}});
   // Access=0 does not reliably yield access-denied using a DACL. No existing
   // ACL is changed. These rows SIMULATE diagnostic state, not OS denials.
   var exception=provider.GetNestedType("NativePathOpenException",BindingFlags.NonPublic);
   var errorJson=provider.GetMethod("ErrorJson",BindingFlags.NonPublic|BindingFlags.Static);
   stage="simulation";foreach(int code in new int[]{0,2,3,5,21,32,87,206,1117}) {
    var fault=(Exception)Activator.CreateInstance(exception,new object[]{"path_open_failed",code,7});
    var r=json.Deserialize<Dictionary<string,object>>((string)errorJson.Invoke(null,new object[]{fault}));r["exit_code"]=1;
    var row=Safe(code==5?"access_denied_simulated":"simulated_"+code.ToString(),"isolated_diagnostic_state_simulation",r,7);Need(Convert.ToInt32(row["win32_error"])==code);cases.Add(row);
   }
   // Error text is never an OS message, exception stack or source path.
   var generic=json.Deserialize<Dictionary<string,object>>((string)errorJson.Invoke(null,new object[]{new IOException("PRIVATE_PATH_OR_CONTENT_MARKER")}));
   Need(Convert.ToString(generic["error"])=="native_storage_failed"&&!generic.ContainsKey("win32_error"));
   var privateMessage=json.Deserialize<Dictionary<string,object>>((string)errorJson.Invoke(null,new object[]{new InvalidOperationException("PRIVATE_PATH_OR_CONTENT_MARKER")}));Need(Convert.ToString(privateMessage["error"])=="native_storage_failed");
   var injected=(Exception)Activator.CreateInstance(exception,new object[]{"PRIVATE_PATH_OR_CONTENT_MARKER",5,7});
   var injectedResult=json.Deserialize<Dictionary<string,object>>((string)errorJson.Invoke(null,new object[]{injected}));Need(Convert.ToString(injectedResult["error"])=="native_storage_failed");
   var summary=new {schema="native-source-synthetic-diagnostics/1",cases=cases,actual_cases=4,simulated_cases=9,sharing_conflict_actually_reproduced=sharingReproduced,access_denied_actual_reproduction="NOT_CLAIMED_access_zero",existing_acl_changes=false,source_content_read=false,synthetic_objects_deleted=false,original_source_path_checked=false,ocr_executed=false,seventh_attempt_reserved=false,identity=(object)null,valuation_allowed=false,passport_issuance_allowed=false,decision="BLOCKED"};
   string serialized=json.Serialize(summary);Need(serialized.IndexOf(root,StringComparison.OrdinalIgnoreCase)<0&&serialized.IndexOf("PRIVATE_PATH_OR_CONTENT_MARKER",StringComparison.Ordinal)<0);
   Console.WriteLine(serialized);return 0;
   } catch(Exception e) {var inner=e is TargetInvocationException&&e.InnerException!=null?e.InnerException:e;string code=System.Text.RegularExpressions.Regex.IsMatch(inner.Message,"^[a-z_]+$")?inner.Message:"test_exception";Console.WriteLine(json.Serialize(new {error="native_synthetic_test_failed",stage=stage,code=code,last=lastSafe}));return 1;}
 }
}
