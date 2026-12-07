using System;
using System.IO;
using System.Text;
using System.Diagnostics;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Security.Principal;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

// User-launched desktop entry point. No archive API, policy change, task,
// registry mutation, browser debugging port or elevation is used.
public static class PhotoStationDesktop {
 static readonly JavaScriptSerializer JSON=new JavaScriptSerializer();
 const string Caption="NUMIS VIA – fotografická stanica";
 delegate bool WindowCallback(IntPtr window,IntPtr data);
 [DllImport("user32.dll")]static extern bool EnumWindows(WindowCallback callback,IntPtr data);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int GetWindowText(IntPtr window,StringBuilder text,int max);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int GetClassName(IntPtr window,StringBuilder text,int max);
 [DllImport("user32.dll")]static extern bool IsWindowVisible(IntPtr window);
 [DllImport("user32.dll")]static extern uint GetWindowThreadProcessId(IntPtr window,out uint pid);
 [DllImport("user32.dll")]static extern bool IsIconic(IntPtr window);
 [DllImport("user32.dll")]static extern bool ShowWindowAsync(IntPtr window,int mode);
 [DllImport("user32.dll")]static extern bool SetForegroundWindow(IntPtr window);
 [DllImport("user32.dll")]static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")]static extern bool PostMessage(IntPtr window,uint message,IntPtr a,IntPtr b);
 [DllImport("kernel32.dll")]static extern IntPtr GetStdHandle(int id);
 [DllImport("kernel32.dll")]static extern bool SetHandleInformation(IntPtr handle,uint mask,uint flags);
 static void Need(bool b,string error){if(!b)throw new InvalidOperationException(error);}
 static string Hash(byte[] bytes){using(var h=SHA256.Create())return BitConverter.ToString(h.ComputeHash(bytes)).Replace("-","").ToLowerInvariant();}
 static void Output(object value){using(var writer=new StreamWriter(Console.OpenStandardOutput(),new UTF8Encoding(false))){writer.WriteLine(JSON.Serialize(value));writer.Flush();}}
 static Dictionary<string,object> Describe(IntPtr window){
  if(!IsWindowVisible(window))return null;var title=new StringBuilder(512);var cls=new StringBuilder(128);GetWindowText(window,title,512);GetClassName(window,cls,128);
  if(!title.ToString().StartsWith(Caption,StringComparison.OrdinalIgnoreCase)||!cls.ToString().StartsWith("Chrome_WidgetWin_",StringComparison.Ordinal))return null;
  uint pid;GetWindowThreadProcessId(window,out pid);try{using(var p=Process.GetProcessById((int)pid)){if(p.ProcessName!="chrome"&&p.ProcessName!="msedge")return null;return new Dictionary<string,object>{{"hwnd",window.ToInt64().ToString()},{"pid",pid},{"started",p.StartTime.ToUniversalTime().Ticks.ToString()}};}}catch{return null;}
 }
 static List<Dictionary<string,object>> Windows(){var list=new List<Dictionary<string,object>>();EnumWindows(delegate(IntPtr w,IntPtr d){var item=Describe(w);if(item!=null)list.Add(item);return true;},IntPtr.Zero);return list;}
 static IntPtr VerifiedWindow(string handle,string pid,string started){long h;Need(Int64.TryParse(handle,out h),"window_invalid");var window=new IntPtr(h);var info=Describe(window);Need(info!=null&&Convert.ToString(info["pid"])==pid&&Convert.ToString(info["started"])==started,"window_no_longer_valid");return window;}
 static bool Activate(IntPtr window){if(IsIconic(window))ShowWindowAsync(window,9);return GetForegroundWindow()==window||SetForegroundWindow(window);}
 static string Quote(string s){Need(s.IndexOf('"')<0,"path_invalid");return "\""+s+"\"";}
 [STAThread]static int Main(string[] args){
  try{
   if(args.Length==1&&args[0]=="--probe"){Output(new {valid=true,windows=Windows()});return 0;}
   if(args.Length==4&&(args[0]=="--activate"||args[0]=="--close")){var w=VerifiedWindow(args[1],args[2],args[3]);bool ok=args[0]=="--close"?PostMessage(w,0x10,IntPtr.Zero,IntPtr.Zero):Activate(w);Output(new {valid=true,activated=ok});return ok?0:2;}
   Need(args.Length==0||args.Length==1&&args[0]=="--test-launch","invalid_launcher_arguments");string exe=System.Reflection.Assembly.GetExecutingAssembly().Location;var m=JSON.Deserialize<Dictionary<string,object>>(File.ReadAllText(exe+".json",Encoding.UTF8));string root=Convert.ToString(m["project_root"]),node=Convert.ToString(m["node_executable"]);
   Need(Hash(File.ReadAllBytes(exe))==Convert.ToString(m["executable_sha256"])&&Hash(File.ReadAllBytes(Path.Combine(root,"native","PhotoStationDesktop.cs")))==Convert.ToString(m["source_sha256"]),"desktop_launcher_integrity_failed");Need(File.Exists(node)&&File.Exists(Path.Combine(root,"scripts","station-desktop.mjs")),"launcher_files_missing");
   string mutexName="Local\\NUMISVIA-"+WindowsIdentity.GetCurrent().User.Value+"-"+Hash(Encoding.UTF8.GetBytes(root.ToUpperInvariant())).Substring(0,16);
   using(var mutex=new Mutex(false,mutexName)){
    bool held=false;try{try{held=mutex.WaitOne(45000);}catch(AbandonedMutexException){held=true;}Need(held,"launcher_busy");
     // Keep a test/parent output pipe out of detached server descendants.
     // These flags affect only this launcher's own process handles.
     SetHandleInformation(GetStdHandle(-10),1,0);SetHandleInformation(GetStdHandle(-11),1,0);SetHandleInformation(GetStdHandle(-12),1,0);
     var start=new ProcessStartInfo(node,Quote(Path.Combine(root,"scripts","station-desktop.mjs"))+" --handshake");start.WorkingDirectory=root;start.UseShellExecute=false;start.CreateNoWindow=true;start.WindowStyle=ProcessWindowStyle.Hidden;start.RedirectStandardOutput=true;start.RedirectStandardError=true;start.EnvironmentVariables["NUMIS_VIA_DESKTOP_EXE"]=exe;
     using(var p=new Process()){p.StartInfo=start;p.Start();var line=p.StandardOutput.ReadLineAsync();var errorLine=p.StandardError.ReadLineAsync();if(!line.Wait(60000)){p.Kill();throw new InvalidOperationException("launcher_timeout");}if(!p.WaitForExit(3000))p.Kill();Need(line.Result!=null&&line.Result.Length<16384,"station_launch_failed_"+(errorLine.IsCompleted?errorLine.Result:"no_response"));var r=JSON.Deserialize<Dictionary<string,object>>(line.Result);var window=VerifiedWindow(Convert.ToString(r["hwnd"]),Convert.ToString(r["pid"]),Convert.ToString(r["started"]));bool activated=Activate(window);r["activated"]=activated;Output(r);return 0;}
    }finally{if(held)mutex.ReleaseMutex();}
   }
  }catch(Exception e){string error=e is InvalidOperationException?e.Message:"desktop_launcher_failed";Output(new {valid=false,error=error});if(args.Length==0)MessageBox.Show("NUMIS VIA: "+error+"\nOchranu Windows nemenite. Udaje sa nemenili.","NUMIS VIA",MessageBoxButtons.OK,MessageBoxIcon.Error);return 1;}
 }
}
