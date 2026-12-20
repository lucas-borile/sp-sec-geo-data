using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Text;
using System.Web.Script.Serialization;

public static class NeighborhoodShapefile {
    class Ring { public List<double[]> Points; public double Area; }
    static int BigInt(BinaryReader reader) { var bytes=reader.ReadBytes(4);if(bytes.Length!=4)throw new EndOfStreamException();Array.Reverse(bytes);return BitConverter.ToInt32(bytes,0); }
    static double Area(List<double[]> ring) { double sum=0;for(int i=1;i<ring.Count;i++)sum+=ring[i-1][0]*ring[i][1]-ring[i][0]*ring[i-1][1];return sum/2; }
    static bool Inside(List<double[]> ring,double[] p) {
        bool inside=false;
        for(int i=0,j=ring.Count-1;i<ring.Count;j=i++) {
            double[] a=ring[i],b=ring[j];
            double cross=(p[0]-a[0])*(b[1]-a[1])-(p[1]-a[1])*(b[0]-a[0]);
            if(Math.Abs(cross)<1e-11&&p[0]>=Math.Min(a[0],b[0])-1e-10&&p[0]<=Math.Max(a[0],b[0])+1e-10&&p[1]>=Math.Min(a[1],b[1])-1e-10&&p[1]<=Math.Max(a[1],b[1])+1e-10)return true;
            if((a[1]>p[1])!=(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside;
        }
        return inside;
    }
    public static Dictionary<string,object> Geometry(List<List<double[]>> input) {
        var rings=input.Select(points=>new Ring{Points=points,Area=Area(points)}).ToList();
        if(rings.Any(ring=>ring.Points.Count<4||ring.Area==0))throw new InvalidDataException("Degenerate polygon ring");
        var outers=rings.Where(ring=>ring.Area<0).ToList();
        var holes=rings.Where(ring=>ring.Area>0).ToList();
        if(outers.Count==0)throw new InvalidDataException("No ESRI clockwise exterior ring");
        var polygons=outers.Select(ring=>new List<List<double[]>>{new List<double[]>(ring.Points.AsEnumerable().Reverse())}).ToList();
        foreach(var hole in holes) {
            int parent=-1;double smallest=Double.MaxValue;
            for(int i=0;i<outers.Count;i++)if(Math.Abs(outers[i].Area)<smallest&&Inside(outers[i].Points,hole.Points[0])){parent=i;smallest=Math.Abs(outers[i].Area);}
            if(parent<0)throw new InvalidDataException("Unassigned interior ring");
            polygons[parent].Add(new List<double[]>(hole.Points.AsEnumerable().Reverse()));
        }
        return polygons.Count==1?new Dictionary<string,object>{{"type","Polygon"},{"coordinates",polygons[0]}}:new Dictionary<string,object>{{"type","MultiPolygon"},{"coordinates",polygons}};
    }
    public static Dictionary<string,object> Read(string path) {
        using(var zip=ZipFile.OpenRead(path)) {
            var cpg=zip.Entries.Single(entry=>entry.Name.EndsWith(".cpg",StringComparison.OrdinalIgnoreCase));
            using(var r=new StreamReader(cpg.Open()))if(r.ReadToEnd().Trim()!="UTF-8")throw new InvalidDataException("Expected UTF-8 DBF");
            var prj=zip.Entries.Single(entry=>entry.Name.EndsWith(".prj",StringComparison.OrdinalIgnoreCase));string projection;
            using(var r=new StreamReader(prj.Open()))projection=r.ReadToEnd();
            if(!projection.Contains("SIRGAS_2000")||!projection.Contains("Degree"))throw new InvalidDataException("Unexpected CRS");
            var table=new List<Dictionary<string,string>>();
            using(var reader=new BinaryReader(zip.Entries.Single(entry=>entry.Name.EndsWith(".dbf")).Open())) {
                byte[] header=reader.ReadBytes(32);int count=BitConverter.ToInt32(header,4),headerLength=BitConverter.ToUInt16(header,8),recordLength=BitConverter.ToUInt16(header,10);
                var fields=new List<Tuple<string,int,int>>();int offset=1;
                for(int position=32;position<headerLength-1;position+=32) { var bytes=reader.ReadBytes(32);string name=Encoding.ASCII.GetString(bytes,0,11).TrimEnd('\0');int length=bytes[16];fields.Add(Tuple.Create(name,offset,length));offset+=length; }
                if(offset!=recordLength||reader.ReadByte()!=13)throw new InvalidDataException("Invalid DBF record layout");
                for(int i=0;i<count;i++) {
                    var bytes=reader.ReadBytes(recordLength);if(bytes.Length!=recordLength)throw new EndOfStreamException();
                    if(bytes[0]==42){table.Add(null);continue;}
                    var row=new Dictionary<string,string>();foreach(var field in fields)row.Add(field.Item1,Encoding.UTF8.GetString(bytes,field.Item2,field.Item3).Trim());table.Add(row);
                }
            }
            var features=new List<object>();var codes=new HashSet<string>();
            using(var reader=new BinaryReader(zip.Entries.Single(entry=>entry.Name.EndsWith(".shp")).Open())) {
                var header=reader.ReadBytes(100);if(header.Length!=100||BitConverter.ToInt32(header,32)!=5)throw new InvalidDataException("Expected polygon Shapefile");
                int index=0;
                while(index<table.Count) {
                    int number=BigInt(reader),length=BigInt(reader)*2;if(number!=index+1)throw new InvalidDataException("Invalid Shapefile order");
                    byte[] content=reader.ReadBytes(length);if(content.Length!=length)throw new EndOfStreamException();
                    var row=table[index++];if(row==null)continue;
                    using(var shape=new BinaryReader(new MemoryStream(content))) {
                        int type=shape.ReadInt32();if(type==0)throw new InvalidDataException("Null neighborhood geometry");if(type!=5)throw new InvalidDataException("Unexpected shape type");
                        double[] bbox={shape.ReadDouble(),shape.ReadDouble(),shape.ReadDouble(),shape.ReadDouble()};
                        int partCount=shape.ReadInt32(),pointCount=shape.ReadInt32();var starts=new int[partCount+1];for(int i=0;i<partCount;i++)starts[i]=shape.ReadInt32();starts[partCount]=pointCount;
                        var points=new double[pointCount][];for(int i=0;i<pointCount;i++){double x=shape.ReadDouble(),y=shape.ReadDouble();if(Double.IsNaN(x)||Double.IsNaN(y)||x<-54||x>-43||y<-26||y>-19)throw new InvalidDataException("Unexpected geographic coordinate");points[i]=new[]{x,y};}
                        var rings=new List<List<double[]>>();for(int p=0;p<partCount;p++){var ring=new List<double[]>();for(int i=starts[p];i<starts[p+1];i++)ring.Add(points[i]);if(ring.Count<4||ring[0][0]!=ring[ring.Count-1][0]||ring[0][1]!=ring[ring.Count-1][1])throw new InvalidDataException("Unclosed polygon ring");rings.Add(ring);}
                        string code=row["CD_BAIRRO"],city=row["CD_MUN"];if(!codes.Add(code)||!code.StartsWith(city)||!city.StartsWith("35")||String.IsNullOrWhiteSpace(row["NM_BAIRRO"]))throw new InvalidDataException("Invalid neighborhood code/name");
                        features.Add(new Dictionary<string,object>{{"type","Feature"},{"id",code},{"bbox",bbox},{"properties",new Dictionary<string,object>{{"code",code},{"name",row["NM_BAIRRO"]},{"cityId",city},{"cityName",row["NM_MUN"]},{"reference",2022}}},{"geometry",Geometry(rings)}});
                    }
                }
                if(reader.BaseStream.ReadByte()!=-1)throw new InvalidDataException("SHP/DBF record count mismatch");
            }
            return new Dictionary<string,object>{{"type","FeatureCollection"},{"features",features},{"sourceCrs",projection}};
        }
    }
}
