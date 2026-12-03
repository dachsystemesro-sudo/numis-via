using System;
using System.IO;
using System.Text;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
using System.Security.Cryptography;
using System.Web.Script.Serialization;
using Microsoft.Win32.SafeHandles;
using System.Windows.Forms;
using System.Management;

// Read-only WPD adapter. Vtable order and PROPERTYKEYs follow Microsoft's
// PortableDeviceApi.h / PortableDeviceTypes.h / PortableDevice.h. No device
// mutation interface methods are exposed or invoked by this program.
public static class PhotoStationDevice {
 [StructLayout(LayoutKind.Sequential,Pack=4)] struct Key { public Guid fmt;public uint id;public Key(string f,uint i){fmt=new Guid(f);id=i;} }
 [StructLayout(LayoutKind.Explicit,Size=24)] struct Variant {[FieldOffset(0)]public ushort type;[FieldOffset(8)]public double date;}
 [ComImport,Guid("a1567595-4c2f-4574-a6fa-ecef917b9a40"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface Manager {
  void GetDevices(IntPtr ids,ref uint count);void RefreshDeviceList();
  void Friendly([MarshalAs(UnmanagedType.LPWStr)]string id,[Out,MarshalAs(UnmanagedType.LPWStr)]StringBuilder name,ref uint length);
 }
 [ComImport,Guid("625e2df8-6392-4cf0-9ad1-3cfa5f17775c"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface Device {
  void Open([MarshalAs(UnmanagedType.LPWStr)]string id,Values info);void UnusedSend();void Content(out Content content);void UnusedCapabilities();void Cancel();void Close();
 }
 [ComImport,Guid("6a96ed84-7c73-4480-9938-bf5af477d426"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface Content {
  void EnumObjects(uint flags,[MarshalAs(UnmanagedType.LPWStr)]string parent,IntPtr filter,out EnumIDs ids);void Properties(out Properties p);void Transfer(out Resources r);
 }
 [ComImport,Guid("10ece955-cf41-4728-bfa0-41eedf1bbf19"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface EnumIDs {
  [PreserveSig]int Next(uint count,IntPtr ids,ref uint fetched);void Skip(uint count);void Reset();
 }
 [ComImport,Guid("7f6d695c-03df-4439-a809-59266beee3a6"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface Properties {
  void UnusedSupported();void UnusedAttributes();void GetValues([MarshalAs(UnmanagedType.LPWStr)]string id,IntPtr keys,out Values values);
 }
 [ComImport,Guid("fd8878ac-d841-4d17-891c-e6829cdb6934"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface Resources {
  void UnusedSupported();void UnusedAttributes();void GetStream([MarshalAs(UnmanagedType.LPWStr)]string id,ref Key key,uint mode,ref uint optimal,out IStream stream);
 }
 [ComImport,Guid("6848f6f2-3155-4f86-b6f5-263eeeab3143"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface Values {
  void UnusedCount();void UnusedAt();void UnusedSet();void GetValue(ref Key key,out Variant value);
  void SetString(ref Key key,[MarshalAs(UnmanagedType.LPWStr)]string value);void GetString(ref Key key,[MarshalAs(UnmanagedType.LPWStr)]out string value);
  void SetUInt(ref Key key,uint value);void UnusedGetUInt();void UnusedSetInt();void UnusedGetInt();void UnusedSetULong();void GetULong(ref Key key,out ulong value);
  void UnusedSetLong();void UnusedGetLong();void UnusedSetFloat();void UnusedGetFloat();void UnusedSetError();void UnusedGetError();void UnusedSetKey();void UnusedGetKey();void UnusedSetBool();void UnusedGetBool();void UnusedSetUnknown();void UnusedGetUnknown();void UnusedSetGuid();void GetGuid(ref Key key,out Guid value);
 }
 static readonly string Obj="ef6b490d-5cd8-437a-affc-da8b60ee4a3c";
 static readonly JavaScriptSerializer JSON=new JavaScriptSerializer(){MaxJsonLength=18000000};
 static string Hash(byte[] b){using(var h=SHA256.Create())return BitConverter.ToString(h.ComputeHash(b)).Replace("-","").ToLowerInvariant();}
 static void Need(bool condition,string code){if(!condition)throw new InvalidOperationException(code);}
 static void Release(object o){if(o!=null&&Marshal.IsComObject(o))Marshal.FinalReleaseComObject(o);}
 static string Text(Values v,uint id){try{var k=new Key(Obj,id);string s;v.GetString(ref k,out s);return s??"";}catch(COMException){return "";}}
 static ulong Size(Values v){try{var k=new Key(Obj,11);ulong n;v.GetULong(ref k,out n);return n;}catch(COMException){return 0;}}
 static string Date(Values v){try{var k=new Key(Obj,19);Variant n;v.GetValue(ref k,out n);return n.type==7?System.DateTime.FromOADate(n.date).ToUniversalTime().ToString("o"):"";}catch{return "";}}
 static List<string> Children(Content content,string id){
  var result=new List<string>();EnumIDs ids;content.EnumObjects(0,id,IntPtr.Zero,out ids);IntPtr buf=Marshal.AllocCoTaskMem(IntPtr.Size*32);
  try{while(true){uint fetched=0;int hr=ids.Next(32,buf,ref fetched);if(hr<0)Marshal.ThrowExceptionForHR(hr);for(int i=0;i<fetched;i++){IntPtr p=Marshal.ReadIntPtr(buf,i*IntPtr.Size);try{result.Add(Marshal.PtrToStringUni(p));}finally{Marshal.FreeCoTaskMem(p);}}Need(result.Count<=20000,"wpd_inventory_limit");if(fetched<32)break;}}
  finally{Marshal.FreeCoTaskMem(buf);Release(ids);}return result;
 }
 static Dictionary<string,object> Metadata(Properties props,string id){Values v;props.GetValues(id,IntPtr.Zero,out v);try{return new Dictionary<string,object>{{"object_id",id},{"persistent_id",Text(v,5)},{"name",Text(v,12)==""?Text(v,4):Text(v,12)},{"size",Size(v)},{"modified",Date(v)}};}finally{Release(v);}}
 static bool Folder(Properties props,string id){Values v;props.GetValues(id,IntPtr.Zero,out v);try{var key=new Key(Obj,7);Guid g;v.GetGuid(ref key,out g);return g==new Guid("27e2e392-a111-48e0-ab0c-e17705a05f85")||g==new Guid("99ed0160-17ff-4c44-9d98-1d7a6f941921");}catch{return false;}finally{Release(v);}}
 static List<Dictionary<string,object>> Devices(){
  var manager=(Manager)Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("0af10cec-2ecd-4b92-9581-34f6ae0637f3")));var list=new List<Dictionary<string,object>>();
  try{manager.RefreshDeviceList();uint count=0;manager.GetDevices(IntPtr.Zero,ref count);Need(count<=32,"wpd_device_limit");IntPtr buffer=Marshal.AllocCoTaskMem((int)Math.Max(1,count)*IntPtr.Size);
   try{manager.GetDevices(buffer,ref count);for(int i=0;i<count;i++){IntPtr p=Marshal.ReadIntPtr(buffer,i*IntPtr.Size);string id;try{id=Marshal.PtrToStringUni(p);}finally{Marshal.FreeCoTaskMem(p);}if(id.IndexOf("vid_04e8",StringComparison.OrdinalIgnoreCase)<0)continue;uint length=0;manager.Friendly(id,null,ref length);var name=new StringBuilder((int)length);manager.Friendly(id,name,ref length);list.Add(new Dictionary<string,object>{{"device_id",id},{"name",name.ToString()},{"device_key",Hash(Encoding.UTF8.GetBytes(id))}});}}
   finally{Marshal.FreeCoTaskMem(buffer);}
  }finally{Release(manager);}return list;
 }
 static byte[] Read(Resources resources,string id){
  var key=new Key("e81e79be-34f0-41bf-b53f-f1a06ae87842",0);uint optimal=65536;IStream stream;resources.GetStream(id,ref key,0,ref optimal,out stream);IntPtr fetched=Marshal.AllocCoTaskMem(4);
  try{var buffer=new byte[65536];using(var output=new MemoryStream()){while(true){Marshal.WriteInt32(fetched,0);stream.Read(buffer,buffer.Length,fetched);int count=Marshal.ReadInt32(fetched);if(count==0)break;Need(count>0&&count<=buffer.Length&&output.Length+count<=10485760,"wpd_photo_size_limit");output.Write(buffer,0,count);}Need(output.Length>0,"wpd_empty_stream");return output.ToArray();}}
  finally{Marshal.FreeCoTaskMem(fetched);Release(stream);}
 }
 static object Operate(string command,Dictionary<string,object> request){
  var available=Devices();if(command=="devices")return new {valid=true,devices=available};
  string deviceId=Convert.ToString(request["device_id"]);Need(available.Exists(x=>Convert.ToString(x["device_id"])==deviceId),"samsung_not_connected");
  var device=(Device)Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("728a21c5-3d9e-48d7-9810-864848f0f404")));var client=(Values)Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("0c15d503-d017-47ce-9016-7b3f978721cc")));var access=new Key("204d9f0c-2292-4080-9f42-40664e70f859",9);client.SetUInt(ref access,0x80000000);
  Content content=null;Properties props=null;Resources resources=null;
  try{device.Open(deviceId,client);device.Content(out content);content.Properties(out props);
   if(command=="inventory"){
    var camera=new List<string>();var queue=new Queue<Tuple<string,string,int>>();queue.Enqueue(Tuple.Create("DEVICE","",0));int visited=0;
    while(queue.Count>0){var q=queue.Dequeue();foreach(string id in Children(content,q.Item1)){Need(++visited<=5000,"wpd_folder_limit");if(!Folder(props,id))continue;var m=Metadata(props,id);string name=Convert.ToString(m["name"]),p=q.Item2+"/"+name;if(p.EndsWith("/DCIM/Camera",StringComparison.OrdinalIgnoreCase)){camera.Add(id);continue;}if(q.Item3<5)queue.Enqueue(Tuple.Create(id,p,q.Item3+1));}}
    Need(camera.Count==1,"camera_folder_not_unique");var photos=new List<Dictionary<string,object>>();foreach(string id in Children(content,camera[0])){var m=Metadata(props,id);string ext=Path.GetExtension(Convert.ToString(m["name"])).ToLowerInvariant();if(ext==".jpg"||ext==".jpeg"||ext==".png"||ext==".webp")photos.Add(m);}
    return new {valid=true,device_key=Hash(Encoding.UTF8.GetBytes(deviceId)),camera_object=camera[0],photos=photos};
   }
   Need(command=="read","wpd_action_invalid");string objectId=Convert.ToString(request["object_id"]);var before=Metadata(props,objectId);Need(Convert.ToUInt64(before["size"])>0&&Convert.ToUInt64(before["size"])<=10485760,"wpd_photo_size_limit");content.Transfer(out resources);
   var first=Read(resources,objectId);var second=Read(resources,objectId);var after=Metadata(props,objectId);string hash=Hash(first);
   Need(hash==Hash(second)&&first.Length==second.Length&&first.LongLength==(long)Convert.ToUInt64(before["size"])&&JSON.Serialize(before)==JSON.Serialize(after),"wpd_source_changed_or_transfer_mismatch");
   return new {valid=true,metadata=before,sha256=hash,second_read_sha256=Hash(second),bytes=first.Length,data=Convert.ToBase64String(first),verification="two_read_only_wpd_streams_not_device_supplied_checksum"};
  }finally{Release(resources);Release(props);Release(content);try{device.Close();}catch{}Release(client);Release(device);}
 }
 [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)]static extern SafeFileHandle CreateFileW(string path,uint access,uint share,IntPtr sa,uint creation,uint flags,IntPtr template);
 [DllImport("kernel32.dll",SetLastError=true)]static extern bool DeviceIoControl(SafeFileHandle h,uint control,IntPtr input,uint inputSize,byte[] output,uint outputSize,out uint returned,IntPtr overlapped);
 [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)]static extern bool GetVolumeNameForVolumeMountPointW(string root,StringBuilder name,uint size);
 [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)]static extern bool GetVolumeInformationW(string root,StringBuilder label,uint labelSize,out uint serial,out uint maxComponent,out uint flags,StringBuilder filesystem,uint filesystemSize);
 static object Volume(string path){
  string root=Path.GetPathRoot(Path.GetFullPath(path));Need(root.Length==3&&root[1]==':',"local_volume_required");var disks=new List<uint>();
  using(var h=CreateFileW("\\\\.\\"+root.Substring(0,2),0,3,IntPtr.Zero,3,0,IntPtr.Zero)){
   Need(!h.IsInvalid,"volume_open_failed");byte[] b=new byte[4096];uint used;Need(DeviceIoControl(h,0x00560000,IntPtr.Zero,0,b,(uint)b.Length,out used,IntPtr.Zero),"volume_extents_unavailable");uint n=BitConverter.ToUInt32(b,0);Need(n>0&&n<=128&&used>=8+n*24,"volume_extents_invalid");for(int i=0;i<n;i++)disks.Add(BitConverter.ToUInt32(b,8+i*24));
  }
  var guid=new StringBuilder(128);Need(GetVolumeNameForVolumeMountPointW(root,guid,128),"volume_guid_unavailable");var label=new StringBuilder(261);var filesystem=new StringBuilder(64);uint serial,max,flags;
  Need(GetVolumeInformationW(root,label,261,out serial,out max,out flags,filesystem,64),"volume_information_unavailable");
  var physical=new List<Dictionary<string,object>>();var unique=new HashSet<uint>(disks);
  try{foreach(uint number in unique){using(var search=new ManagementObjectSearcher("SELECT Index,Model,SerialNumber,PNPDeviceID,Size FROM Win32_DiskDrive WHERE Index="+number)){using(var rows=search.Get()){
   foreach(ManagementObject row in rows){using(row){string deviceSerial=Convert.ToString(row["SerialNumber"]).Trim(),pnp=Convert.ToString(row["PNPDeviceID"]).Trim();physical.Add(new Dictionary<string,object>{{"number",number},{"model",Convert.ToString(row["Model"]).Trim()},{"serial",deviceSerial},{"pnp_id",pnp},{"size",Convert.ToUInt64(row["Size"])}});}}
  }}}}catch(ManagementException){physical.Clear();}
  var drive=new DriveInfo(root);return new {valid=true,disks=disks,filesystem=filesystem.ToString(),volume_guid=guid.ToString(),volume_serial=serial.ToString("x8"),label=label.ToString(),capacity=drive.TotalSize,free_bytes=drive.AvailableFreeSpace,physical=physical};
 }
 [STAThread]static int Main(string[] args){Console.InputEncoding=new UTF8Encoding(false);Console.OutputEncoding=new UTF8Encoding(false);try{
  Need(args.Length>0,"station_command_required");object result;
  if(args[0]=="volume")result=Volume(args[1]);
  else if(args[0]=="choose-backup-parent"||args[0]=="choose-source-folder"){using(var dialog=new FolderBrowserDialog()){dialog.ShowNewFolderButton=false;dialog.Description=args[0]=="choose-backup-parent"?"Vyberte priecinok na DRUHOM NTFS disku; existujuce data sa nemenia":"Vyberte lokalny priecinok fotografii; zdroj sa nebude menit";Need(dialog.ShowDialog()==DialogResult.OK,"selection_cancelled");result=new {valid=true,path=dialog.SelectedPath};}}
  else {string input=Console.In.ReadToEnd();var request=String.IsNullOrWhiteSpace(input)?new Dictionary<string,object>():JSON.Deserialize<Dictionary<string,object>>(input);result=Operate(args[0],request);}
  Console.WriteLine(JSON.Serialize(result));return 0;
 }catch(Exception e){string error=e is InvalidOperationException?e.Message:e is COMException?"wpd_hresult_"+((COMException)e).ErrorCode.ToString("x8"):"station_native_failed";Console.WriteLine(JSON.Serialize(new {valid=false,error=error}));return 1;}}
}
