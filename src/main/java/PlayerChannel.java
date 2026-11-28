
import java.io.Closeable;
import java.io.IOException;

public interface PlayerChannel extends Closeable 
{
    String receive() throws IOException;
    void send (String message) throws IOException;
}
