import com.sun.source.util.JavacTask;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;
import javax.lang.model.element.*;
import javax.lang.model.type.TypeKind;
import javax.lang.model.type.TypeMirror;
import javax.lang.model.util.Elements;
import javax.tools.*;

/**
 * Asks the Java compiler what a class on the classpath offers to callers.
 * It uses the standard compiler API, the same route a build takes to resolve a symbol.
 * It reports public and protected declarations only and never looks at method bodies.
 *
 * Usage: java ApiProbe.java <classpath> <class name> [class name...]
 */
public class ApiProbe {
    public static void main(String[] args) {
        PrintStream out = new PrintStream(System.out, true, StandardCharsets.UTF_8);
        JavaCompiler compiler = ToolProvider.getSystemJavaCompiler();
        if (compiler == null) { System.err.println("NO_COMPILER"); System.exit(3); }
        DiagnosticCollector<JavaFileObject> quiet = new DiagnosticCollector<>();
        StandardJavaFileManager files = compiler.getStandardFileManager(quiet, null, StandardCharsets.UTF_8);
        JavacTask task = (JavacTask) compiler.getTask(null, files, quiet,
            List.of("-proc:none", "-classpath", args[0]), null, null);
        Elements elements = task.getElements();
        List<String> found = new ArrayList<>();
        for (int i = 1; i < args.length; i++) {
            TypeElement type = elements.getTypeElement(args[i]);
            if (type != null && visible(type)) found.add(describe(type, elements));
        }
        out.println("[" + String.join(",", found) + "]");
    }

    static boolean visible(Element e) {
        return e.getModifiers().contains(Modifier.PUBLIC) || e.getModifiers().contains(Modifier.PROTECTED);
    }

    static String describe(TypeElement type, Elements elements) {
        List<String> members = new ArrayList<>();
        for (Element e : elements.getAllMembers(type)) {
            if (!visible(e)) continue;
            String owner = ((TypeElement) e.getEnclosingElement()).getQualifiedName().toString();
            if (owner.equals("java.lang.Object")) continue;
            if (e.getKind() == ElementKind.CONSTRUCTOR && !owner.contentEquals(type.getQualifiedName())) continue;
            members.add(member(e, owner, type));
        }
        TypeMirror parent = type.getSuperclass();
        return "{" + field("name", type.getQualifiedName()) + "," + field("kind", type.getKind().name().toLowerCase())
            + "," + field("modifiers", modifiers(type)) + "," + field("typeParameters", typeParameters(type.getTypeParameters()))
            + "," + field("extends", parent.getKind() == TypeKind.NONE || parent.toString().equals("java.lang.Object") ? "" : clean(parent))
            + "," + field("implements", type.getInterfaces().stream().map(ApiProbe::clean).collect(Collectors.joining(", ")))
            + "," + field("deprecated", deprecated(type)) + ",\"members\":[" + String.join(",", members) + "]}";
    }

    static String member(Element e, String owner, TypeElement type) {
        String name = e.getSimpleName().toString();
        String signature;
        if (e instanceof ExecutableElement m) {
            String params = m.getParameters().stream().map(p -> clean(p.asType())).collect(Collectors.joining(", "));
            if (m.isVarArgs()) params = params.replaceAll("\\[\\]$", "...");
            String thrown = m.getThrownTypes().stream().map(ApiProbe::clean).collect(Collectors.joining(", "));
            boolean constructor = e.getKind() == ElementKind.CONSTRUCTOR;
            if (constructor) name = type.getSimpleName().toString();
            String generic = typeParameters(m.getTypeParameters());
            signature = (generic.isEmpty() ? "" : generic + " ") + (constructor ? "" : clean(m.getReturnType()) + " ")
                + name + "(" + params + ")" + (thrown.isEmpty() ? "" : " throws " + thrown);
        } else if (e instanceof TypeElement t) {
            signature = t.getKind().name().toLowerCase() + " " + name;
        } else {
            signature = clean(e.asType()) + " " + name;
        }
        return "{" + field("name", name) + "," + field("kind", e.getKind().name().toLowerCase()) + ","
            + field("modifiers", modifiers(e)) + "," + field("signature", signature) + "," + field("owner", owner) + ","
            + field("deprecated", deprecated(e)) + "}";
    }

    static String modifiers(Element e) {
        return e.getModifiers().stream().map(Modifier::toString).collect(Collectors.joining(" "));
    }

    static String typeParameters(List<? extends TypeParameterElement> list) {
        if (list.isEmpty()) return "";
        return "<" + list.stream().map(p -> {
            String bounds = p.getBounds().stream().map(ApiProbe::clean).filter(b -> !b.equals("java.lang.Object")).collect(Collectors.joining(" & "));
            return p.getSimpleName() + (bounds.isEmpty() ? "" : " extends " + bounds);
        }).collect(Collectors.joining(", ")) + ">";
    }

    // "", "deprecated" or "removal"
    static String deprecated(Element e) {
        for (AnnotationMirror a : e.getAnnotationMirrors()) {
            if (!a.getAnnotationType().toString().equals("java.lang.Deprecated")) continue;
            for (var v : a.getElementValues().entrySet())
                if (v.getKey().getSimpleName().contentEquals("forRemoval") && Boolean.TRUE.equals(v.getValue().getValue())) return "removal";
            return "deprecated";
        }
        return "";
    }

    // Type annotations such as @Nonnull make signatures hard to read.
    static String clean(TypeMirror t) {
        return t.toString().replaceAll("@[\\w.]+(\\([^)]*\\))?\\s*", "").replace(",", ", ").replaceAll(",\\s+", ", ").trim();
    }

    static String field(String key, Object value) {
        StringBuilder b = new StringBuilder("\"").append(key).append("\":\"");
        for (char c : value.toString().toCharArray()) {
            if (c == '"' || c == '\\') b.append('\\').append(c);
            else if (c < 32) b.append(String.format("\\u%04x", (int) c));
            else b.append(c);
        }
        return b.append('"').toString();
    }
}
