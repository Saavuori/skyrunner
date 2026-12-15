// A small JSON reader with no dependencies, for the exported content (Runtime/Data/*.json) and the test fixtures.
// Unity has no System.Text.Json, and JsonUtility can't read nested arrays or keyed tables, so the core carries its own.
// Objects keep their keys in document order (the content's tables are ordered: island types, plant weights...).
// Numbers are parsed with double.Parse (correctly rounded on .NET); SkyData re-checks each file's digest after parsing,
// so a runtime whose parser rounds differently is caught at load. Load-time only: never call it in a hot path.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Text;

namespace SkyRunner.Core
{
    public enum JsonKind { Null, Bool, Number, String, Array, Object }

    public sealed class JsonNode
    {
        public JsonKind Kind;
        public bool Bool;
        public double Number;
        public string String;
        public List<JsonNode> Items;
        public List<KeyValuePair<string, JsonNode>> Fields;

        public bool IsNull => Kind == JsonKind.Null;
        public int Count => Kind == JsonKind.Array ? Items.Count : Kind == JsonKind.Object ? Fields.Count : 0;
        public JsonNode this[int i] => Items[i];
        public JsonNode this[string key] { get { var n = Get(key); if (n == null) throw new KeyNotFoundException($"no \"{key}\" in JSON object"); return n; } }
        public JsonNode Get(string key)
        {
            if (Kind != JsonKind.Object) return null;
            foreach (var kv in Fields) if (kv.Key == key) return kv.Value;
            return null;
        }
        public bool Has(string key) => Get(key) != null;
        public double D => Kind == JsonKind.Number ? Number : throw new InvalidOperationException("not a number: " + Kind);
        public int I => (int)D;
        public string S => Kind == JsonKind.String ? String : throw new InvalidOperationException("not a string: " + Kind);
        public double[] Doubles() { var a = new double[Items.Count]; for (int i = 0; i < a.Length; i++) a[i] = Items[i].D; return a; }
        public string[] Strings() { var a = new string[Items.Count]; for (int i = 0; i < a.Length; i++) a[i] = Items[i].S; return a; }
        public IEnumerable<string> Keys { get { foreach (var kv in Fields) yield return kv.Key; } }

        public static JsonNode Num(double v) => new JsonNode { Kind = JsonKind.Number, Number = v };
        public static JsonNode Str(string v) => v == null ? Null() : new JsonNode { Kind = JsonKind.String, String = v };
        public static JsonNode Boolean(bool v) => new JsonNode { Kind = JsonKind.Bool, Bool = v };
        public static JsonNode Null() => new JsonNode { Kind = JsonKind.Null };
        public static JsonNode Arr(params JsonNode[] items) => new JsonNode { Kind = JsonKind.Array, Items = new List<JsonNode>(items) };
        public static JsonNode Arr(IEnumerable<double> v) { var n = new JsonNode { Kind = JsonKind.Array, Items = new List<JsonNode>() }; foreach (var x in v) n.Items.Add(Num(x)); return n; }
        public static JsonNode Obj() => new JsonNode { Kind = JsonKind.Object, Fields = new List<KeyValuePair<string, JsonNode>>() };
        public JsonNode Add(string key, JsonNode v) { Fields.Add(new KeyValuePair<string, JsonNode>(key, v)); return this; }
        public JsonNode Add(string key, double v) => Add(key, Num(v));
        public JsonNode Add(string key, string v) => Add(key, Str(v));
        public JsonNode Add(string key, bool v) => Add(key, Boolean(v));
        public JsonNode Push(JsonNode v) { Items.Add(v); return this; }
    }

    public static class Json
    {
        public static JsonNode Parse(string text)
        {
            int i = 0;
            var v = Value(text, ref i);
            Ws(text, ref i);
            if (i != text.Length) throw new FormatException($"JSON: trailing text at {i}");
            return v;
        }
        static void Ws(string s, ref int i) { while (i < s.Length && (s[i] == ' ' || s[i] == '\n' || s[i] == '\r' || s[i] == '\t')) i++; }
        static JsonNode Value(string s, ref int i)
        {
            Ws(s, ref i);
            if (i >= s.Length) throw new FormatException("JSON: unexpected end");
            char c = s[i];
            if (c == '{')
            {
                var o = JsonNode.Obj(); i++; Ws(s, ref i);
                if (s[i] == '}') { i++; return o; }
                for (;;)
                {
                    Ws(s, ref i);
                    string k = Str(s, ref i); Ws(s, ref i);
                    if (s[i] != ':') throw new FormatException($"JSON: ':' expected at {i}");
                    i++;
                    o.Add(k, Value(s, ref i)); Ws(s, ref i);
                    if (s[i] == ',') { i++; continue; }
                    if (s[i] == '}') { i++; return o; }
                    throw new FormatException($"JSON: ',' or '}}' expected at {i}");
                }
            }
            if (c == '[')
            {
                var a = JsonNode.Arr(); i++; Ws(s, ref i);
                if (s[i] == ']') { i++; return a; }
                for (;;)
                {
                    a.Items.Add(Value(s, ref i)); Ws(s, ref i);
                    if (s[i] == ',') { i++; continue; }
                    if (s[i] == ']') { i++; return a; }
                    throw new FormatException($"JSON: ',' or ']' expected at {i}");
                }
            }
            if (c == '"') return JsonNode.Str(Str(s, ref i));
            if (s.Length - i >= 4 && string.CompareOrdinal(s, i, "true", 0, 4) == 0) { i += 4; return JsonNode.Boolean(true); }
            if (s.Length - i >= 5 && string.CompareOrdinal(s, i, "false", 0, 5) == 0) { i += 5; return JsonNode.Boolean(false); }
            if (s.Length - i >= 4 && string.CompareOrdinal(s, i, "null", 0, 4) == 0) { i += 4; return JsonNode.Null(); }
            int st = i;
            while (i < s.Length && "+-0123456789.eE".IndexOf(s[i]) >= 0) i++;
            if (st == i) throw new FormatException($"JSON: unexpected '{c}' at {i}");
            return JsonNode.Num(double.Parse(s.Substring(st, i - st), NumberStyles.Float, CultureInfo.InvariantCulture));
        }
        static string Str(string s, ref int i)
        {
            if (s[i] != '"') throw new FormatException($"JSON: string expected at {i}");
            i++;
            var b = new StringBuilder();
            for (;;)
            {
                char c = s[i++];
                if (c == '"') return b.ToString();
                if (c != '\\') { b.Append(c); continue; }
                char e = s[i++];
                switch (e)
                {
                    case '"': b.Append('"'); break;
                    case '\\': b.Append('\\'); break;
                    case '/': b.Append('/'); break;
                    case 'b': b.Append('\b'); break;
                    case 'f': b.Append('\f'); break;
                    case 'n': b.Append('\n'); break;
                    case 'r': b.Append('\r'); break;
                    case 't': b.Append('\t'); break;
                    case 'u': b.Append((char)Convert.ToInt32(s.Substring(i, 4), 16)); i += 4; break;
                    default: throw new FormatException($"JSON: bad escape at {i}");
                }
            }
        }

        /// <summary>Every number of a JSON value in document order (as quest/tools/export-data.mjs numbersOf).</summary>
        public static void Numbers(JsonNode n, List<double> into)
        {
            switch (n.Kind)
            {
                case JsonKind.Number: into.Add(n.Number); break;
                case JsonKind.Array: foreach (var x in n.Items) Numbers(x, into); break;
                case JsonKind.Object: foreach (var kv in n.Fields) Numbers(kv.Value, into); break;
            }
        }
    }
}
