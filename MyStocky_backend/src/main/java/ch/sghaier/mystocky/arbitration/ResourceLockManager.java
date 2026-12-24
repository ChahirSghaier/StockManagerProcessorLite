package ch.sghaier.mystocky.arbitration;

import java.util.concurrent.locks.Lock;
import java.util.concurrent.locks.ReentrantLock;
import org.springframework.stereotype.Component;

@Component
public class ResourceLockManager {

    private static final int STRIPE_COUNT = 128;
    private final ReentrantLock[] stripes = new ReentrantLock[STRIPE_COUNT];

    public ResourceLockManager() {
        for (int i = 0; i < STRIPE_COUNT; i++) {
            stripes[i] = new ReentrantLock();
        }
    }

    public Lock acquire(String resourceKey) {
        int stripe = Math.abs(resourceKey.hashCode() % STRIPE_COUNT);
        Lock lock = stripes[stripe];
        lock.lock();
        return lock;
    }

    public void release(Lock lock) {
        lock.unlock();
    }
}
